import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import {
  AnnualPlan,
  AnnualPlanItem,
  AnnualPlanRevenue,
  AnnualPlanStatus,
  PlanItemPriority,
  PlanItemQuarter,
  PlanItemStatus,
  User,
} from '../types';
import { useAuxData } from './useAuxData';
import { useAccessibleSchools, usePermissions } from './usePermissions';
import { filterSchoolsByStatus, SchoolStatusFilter } from '../lib/schoolStatus';
import { calculateAnnualPlanningMetrics } from '../lib/planningCalculations';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { logAuditEvent } from '../lib/auditLogger';

export interface SaveRevenueInput {
  program_id: string;
  nature: 'Custeio' | 'Capital';
  estimated_amount: number;
  expected_installments: number;
  notes?: string;
}

export interface SavePlanItemInput {
  id?: string;
  program_id: string;
  rubric_id?: string | null;
  nature: 'Custeio' | 'Capital';
  title: string;
  category?: string;
  planned_amount: number;
  priority: PlanItemPriority;
  target_quarter: PlanItemQuarter;
  status: PlanItemStatus;
  contract_id?: string | null;
  notes?: string;
}

export const useAnnualPlanning = (user: User) => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const permission = usePermissions(user, 'planning');
  const entriesPermission = usePermissions(user, 'entries');

  const { data: auxData = {
    schools: [],
    programs: [],
    rubrics: [],
    suppliers: [],
    bankAccounts: [],
    paymentMethods: [],
    periods: [],
  } } = useAuxData();

  const [schoolStatusFilter, setSchoolStatusFilter] = useState<SchoolStatusFilter>('ativa');
  const rawAccessibleSchools = useAccessibleSchools(user, auxData.schools);
  const accessibleSchools = useMemo(
    () => filterSchoolsByStatus(rawAccessibleSchools, schoolStatusFilter),
    [rawAccessibleSchools, schoolStatusFilter]
  );

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(user.schoolId || '');
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  // Auto-select school for scoped users or pick first accessible active school
  useEffect(() => {
    if (user.schoolId) {
      if (selectedSchoolId !== user.schoolId) setSelectedSchoolId(user.schoolId);
      return;
    }
    if (accessibleSchools.length > 0) {
      const stillValid = accessibleSchools.some((s: any) => s.id === selectedSchoolId);
      if (!stillValid) {
        setSelectedSchoolId(accessibleSchools[0].id);
      }
    } else if (selectedSchoolId) {
      setSelectedSchoolId('');
    }
  }, [user.schoolId, accessibleSchools, selectedSchoolId]);

  const queryKey = ['annual_planning', selectedSchoolId, selectedYear];

  const { data: planningData, isLoading, refetch } = useQuery({
    queryKey,
    enabled: Boolean(selectedSchoolId),
    queryFn: async () => {
      const [planRes, reprogRes, contractsRes, entriesData] = await Promise.all([
        supabase
          .from('annual_plans')
          .select('*')
          .eq('school_id', selectedSchoolId)
          .eq('year', selectedYear)
          .maybeSingle(),
        supabase
          .from('reprogrammed_balances')
          .select('id, school_id, program_id, rubric_id, nature, period, value')
          .eq('school_id', selectedSchoolId),
        supabase
          .from('supplier_contracts')
          .select('id, school_id, supplier_id, program_id, rubric_id, contract_number, description, monthly_value, total_value, start_date, end_date, category, status, suppliers(name)')
          .eq('school_id', selectedSchoolId)
          .eq('status', 'Ativo'),
        fetchAllRows((from: number, to: number) =>
          supabase
            .from('financial_entries')
            .select('id, school_id, program_id, rubric_id, nature, type, category, status, is_suspended, date, value, plan_item_id')
            .eq('school_id', selectedSchoolId)
            .range(from, to)
        ),
      ]);

      if (planRes.error) throw planRes.error;
      const plan = (planRes.data || null) as AnnualPlan | null;

      let revenues: AnnualPlanRevenue[] = [];
      let items: AnnualPlanItem[] = [];

      if (plan) {
        const [revRes, itemRes] = await Promise.all([
          supabase.from('annual_plan_revenues').select('*').eq('plan_id', plan.id).order('created_at', { ascending: true }),
          supabase.from('annual_plan_items').select('*').eq('plan_id', plan.id).order('created_at', { ascending: true }),
        ]);
        if (revRes.error) throw revRes.error;
        if (itemRes.error) throw itemRes.error;
        revenues = (revRes.data || []) as AnnualPlanRevenue[];
        items = (itemRes.data || []) as AnnualPlanItem[];
      }

      return {
        plan,
        revenues,
        items,
        reprogrammedBalances: reprogRes.data || [],
        activeContracts: contractsRes.data || [],
        entries: entriesData || [],
      };
    },
  });

  const metrics = useMemo(() => {
    return calculateAnnualPlanningMetrics({
      year: selectedYear,
      revenues: planningData?.revenues || [],
      items: planningData?.items || [],
      entries: planningData?.entries || [],
      reprogrammedBalances: planningData?.reprogrammedBalances || [],
      programs: auxData.programs,
      rubrics: auxData.rubrics,
      programFilterId: selectedProgramId || undefined,
    });
  }, [planningData, selectedYear, auxData.programs, auxData.rubrics, selectedProgramId]);

  const ensurePlan = async (): Promise<AnnualPlan> => {
    if (planningData?.plan) return planningData.plan;

    const { data: existing } = await supabase
      .from('annual_plans')
      .select('*')
      .eq('school_id', selectedSchoolId)
      .eq('year', selectedYear)
      .maybeSingle();

    if (existing) return existing as AnnualPlan;

    const { data: created, error } = await supabase
      .from('annual_plans')
      .insert({
        school_id: selectedSchoolId,
        year: selectedYear,
        status: 'Rascunho',
        created_by: user.id || null,
      })
      .select()
      .single();

    if (error) throw error;

    await logAuditEvent({
      user,
      action: 'CREATE',
      entityType: 'planning',
      entityId: created.id,
      schoolId: selectedSchoolId,
      summary: `Planejamento Anual ${selectedYear} iniciado`,
    });

    return created as AnnualPlan;
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey });
  };

  const saveRevenue = async (input: SaveRevenueInput) => {
    if (!selectedSchoolId) return false;
    setIsSaving(true);
    try {
      const plan = await ensurePlan();
      const { data, error } = await supabase
        .from('annual_plan_revenues')
        .upsert(
          {
            plan_id: plan.id,
            program_id: input.program_id,
            nature: input.nature,
            estimated_amount: Number(input.estimated_amount) || 0,
            expected_installments: Math.max(1, Math.min(24, Number(input.expected_installments) || 1)),
            notes: input.notes?.trim() || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'plan_id,program_id,nature' }
        )
        .select()
        .single();

      if (error) throw error;

      const progName = auxData.programs.find((p: any) => p.id === input.program_id)?.name || 'Programa';
      await logAuditEvent({
        user,
        action: 'UPDATE',
        entityType: 'planning',
        entityId: data.id,
        schoolId: selectedSchoolId,
        summary: `Previsão de receita ${selectedYear} atualizada: ${progName} (${input.nature}) — R$ ${Number(input.estimated_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      });

      addToast('Previsão de receita salva com sucesso!', 'success');
      await invalidate();
      return true;
    } catch (err: any) {
      addToast('Erro ao salvar previsão de receita: ' + err.message, 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const deleteRevenue = async (revenueId: string, label: string) => {
    const ok = await confirm({
      title: 'Excluir Previsão de Receita',
      message: `Deseja remover a previsão de "${label}" do planejamento ${selectedYear}?`,
      isDestructive: true,
    });
    if (!ok) return;

    setIsSaving(true);
    try {
      const { error } = await supabase.from('annual_plan_revenues').delete().eq('id', revenueId);
      if (error) throw error;

      await logAuditEvent({
        user,
        action: 'DELETE',
        entityType: 'planning',
        entityId: revenueId,
        schoolId: selectedSchoolId,
        summary: `Previsão de receita removida (${selectedYear}): ${label}`,
      });

      addToast('Previsão removida.', 'info');
      await invalidate();
    } catch (err: any) {
      addToast('Erro ao remover previsão: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const saveItem = async (input: SavePlanItemInput) => {
    if (!selectedSchoolId) return false;
    setIsSaving(true);
    try {
      const plan = await ensurePlan();
      const payload = {
        plan_id: plan.id,
        program_id: input.program_id,
        rubric_id: input.rubric_id || null,
        nature: input.nature,
        title: input.title.trim().toUpperCase(),
        category: input.category?.trim() || 'Compras e Serviços',
        planned_amount: Number(input.planned_amount) || 0,
        priority: input.priority,
        target_quarter: input.target_quarter,
        status: input.status,
        contract_id: input.contract_id || null,
        notes: input.notes?.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (input.id) {
        const { error } = await supabase
          .from('annual_plan_items')
          .update(payload)
          .eq('id', input.id);
        if (error) throw error;

        await logAuditEvent({
          user,
          action: 'UPDATE',
          entityType: 'planning',
          entityId: input.id,
          schoolId: selectedSchoolId,
          summary: `Item planejado atualizado (${selectedYear}): ${payload.title} — R$ ${payload.planned_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        });
        addToast('Item do planejamento atualizado!', 'success');
      } else {
        const { data: created, error } = await supabase
          .from('annual_plan_items')
          .insert({ ...payload, created_by: user.id || null })
          .select()
          .single();
        if (error) throw error;

        await logAuditEvent({
          user,
          action: 'CREATE',
          entityType: 'planning',
          entityId: created.id,
          schoolId: selectedSchoolId,
          summary: `Item planejado adicionado (${selectedYear}): ${payload.title} — R$ ${payload.planned_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        });
        addToast('Item adicionado ao planejamento!', 'success');
      }

      await invalidate();
      return true;
    } catch (err: any) {
      addToast('Erro ao salvar item planejado: ' + err.message, 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const updateItemStatus = async (item: AnnualPlanItem, status: PlanItemStatus) => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('annual_plan_items')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', item.id);
      if (error) throw error;

      await logAuditEvent({
        user,
        action: status === 'Cancelado' ? 'SUSPEND' : 'UPDATE',
        entityType: 'planning',
        entityId: item.id,
        schoolId: selectedSchoolId,
        summary: `Status do item "${item.title}" alterado para ${status} (${selectedYear})`,
      });
      addToast(`Status alterado para ${status}.`, 'success');
      await invalidate();
    } catch (err: any) {
      addToast('Erro ao alterar status do item: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteItem = async (item: AnnualPlanItem) => {
    const ok = await confirm({
      title: 'Excluir Item do Planejamento',
      message: `Deseja excluir definitivamente o item "${item.title}"? Os lançamentos financeiros reais NÃO serão apagados (apenas desvinculados).`,
      isDestructive: true,
    });
    if (!ok) return;

    setIsSaving(true);
    try {
      const { error } = await supabase.from('annual_plan_items').delete().eq('id', item.id);
      if (error) throw error;

      await logAuditEvent({
        user,
        action: 'DELETE',
        entityType: 'planning',
        entityId: item.id,
        schoolId: selectedSchoolId,
        summary: `Item planejado excluído (${selectedYear}): ${item.title}`,
      });
      addToast('Item excluído do planejamento.', 'info');
      await invalidate();
    } catch (err: any) {
      addToast('Erro ao excluir item: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const updatePlanStatus = async (status: AnnualPlanStatus) => {
    if (!selectedSchoolId) return;
    setIsSaving(true);
    try {
      const plan = await ensurePlan();
      const approvalDate = status === 'Aprovado' ? new Date().toISOString().split('T')[0] : plan.approval_date || null;
      const { error } = await supabase
        .from('annual_plans')
        .update({ status, approval_date: approvalDate, updated_at: new Date().toISOString() })
        .eq('id', plan.id);
      if (error) throw error;

      await logAuditEvent({
        user,
        action: 'UPDATE',
        entityType: 'planning',
        entityId: plan.id,
        schoolId: selectedSchoolId,
        summary: `Status do Planejamento Anual ${selectedYear} alterado para ${status}`,
      });
      addToast(`Planejamento ${selectedYear} marcado como ${status}.`, 'success');
      await invalidate();
    } catch (err: any) {
      addToast('Erro ao atualizar status do planejamento: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const importActiveContracts = async () => {
    if (!selectedSchoolId) return;
    const activeContracts = planningData?.activeContracts || [];
    if (activeContracts.length === 0) {
      addToast('Esta escola não possui contratos ativos para importar.', 'info');
      return;
    }

    const existingContractIds = new Set(
      (planningData?.items || []).filter((i) => i.contract_id && i.status !== 'Cancelado').map((i) => i.contract_id)
    );
    const toImport = activeContracts.filter((c: any) => !existingContractIds.has(c.id));

    if (toImport.length === 0) {
      addToast('Todos os contratos ativos desta escola já estão no planejamento.', 'info');
      return;
    }

    const ok = await confirm({
      title: 'Importar Contratos Ativos',
      message: `Encontramos ${toImport.length} contrato(s) ativo(s) ainda não incluídos no planejamento ${selectedYear}. Deseja criar os itens planejados automaticamente com o valor estimado de cada contrato?`,
    });
    if (!ok) return;

    setIsSaving(true);
    try {
      const plan = await ensurePlan();
      const rows = toImport.map((c: any) => {
        const supName = c.suppliers?.name ? ` (${c.suppliers.name})` : '';
        const numTag = c.contract_number ? `CONTRATO ${c.contract_number} — ` : '';
        const estAmount = Number(c.total_value) || (Number(c.monthly_value) || 0) * 12;
        return {
          plan_id: plan.id,
          program_id: c.program_id,
          rubric_id: c.rubric_id || null,
          nature: 'Custeio' as const,
          title: `${numTag}${String(c.description || c.category || 'CONTRATO').toUpperCase()}${supName}`.slice(0, 180),
          category: 'Compras e Serviços',
          planned_amount: Number(estAmount.toFixed(2)),
          priority: 'Alta' as const,
          target_quarter: 'Anual' as const,
          status: 'Em Execução' as const,
          contract_id: c.id,
          notes: `Importado automaticamente do contrato ${c.contract_number || c.id}`,
          created_by: user.id || null,
        };
      });

      const { error } = await supabase.from('annual_plan_items').insert(rows);
      if (error) throw error;

      await logAuditEvent({
        user,
        action: 'CREATE',
        entityType: 'planning',
        entityId: plan.id,
        schoolId: selectedSchoolId,
        summary: `${rows.length} contrato(s) ativo(s) importado(s) para o Planejamento ${selectedYear}`,
      });

      addToast(`${rows.length} contrato(s) importado(s) para o planejamento!`, 'success');
      await invalidate();
    } catch (err: any) {
      addToast('Erro ao importar contratos: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const copyFromPreviousYear = async () => {
    if (!selectedSchoolId) return;
    const prevYear = selectedYear - 1;

    setIsSaving(true);
    try {
      const { data: prevPlan, error: prevErr } = await supabase
        .from('annual_plans')
        .select('*')
        .eq('school_id', selectedSchoolId)
        .eq('year', prevYear)
        .maybeSingle();

      if (prevErr) throw prevErr;
      if (!prevPlan) {
        addToast(`Não há planejamento cadastrado em ${prevYear} para copiar.`, 'warning');
        return;
      }

      const [prevRevRes, prevItemRes] = await Promise.all([
        supabase.from('annual_plan_revenues').select('*').eq('plan_id', prevPlan.id),
        supabase.from('annual_plan_items').select('*').eq('plan_id', prevPlan.id).neq('status', 'Cancelado'),
      ]);

      const prevRevs = prevRevRes.data || [];
      const prevItems = prevItemRes.data || [];

      if (prevRevs.length === 0 && prevItems.length === 0) {
        addToast(`O planejamento de ${prevYear} não possui receitas ou itens para copiar.`, 'warning');
        return;
      }

      const ok = await confirm({
        title: `Copiar Planejamento de ${prevYear}`,
        message: `Copiar ${prevRevs.length} previsão(ões) de receita e ${prevItems.length} item(ns) planejado(s) de ${prevYear} para ${selectedYear}? Itens já existentes serão preservados.`,
      });
      if (!ok) return;

      const targetPlan = await ensurePlan();

      if (prevRevs.length > 0) {
        const revRows = prevRevs.map((r: any) => ({
          plan_id: targetPlan.id,
          program_id: r.program_id,
          nature: r.nature,
          estimated_amount: r.estimated_amount,
          expected_installments: r.expected_installments,
          notes: r.notes,
        }));
        const { error } = await supabase
          .from('annual_plan_revenues')
          .upsert(revRows, { onConflict: 'plan_id,program_id,nature', ignoreDuplicates: true });
        if (error) throw error;
      }

      if (prevItems.length > 0) {
        const existingTitles = new Set(
          (planningData?.items || []).map((i) => `${i.program_id}::${i.nature}::${i.title.trim().toUpperCase()}`)
        );
        const newItemRows = prevItems
          .filter((i: any) => !existingTitles.has(`${i.program_id}::${i.nature}::${String(i.title || '').trim().toUpperCase()}`))
          .map((i: any) => ({
            plan_id: targetPlan.id,
            program_id: i.program_id,
            rubric_id: i.rubric_id || null,
            nature: i.nature,
            title: i.title,
            category: i.category,
            planned_amount: i.planned_amount,
            priority: i.priority,
            target_quarter: i.target_quarter,
            status: 'Planejado' as const,
            contract_id: null,
            notes: i.notes ? `[Copiado de ${prevYear}] ${i.notes}` : `Copiado do planejamento ${prevYear}`,
            created_by: user.id || null,
          }));

        if (newItemRows.length > 0) {
          const { error } = await supabase.from('annual_plan_items').insert(newItemRows);
          if (error) throw error;
        }
      }

      await logAuditEvent({
        user,
        action: 'CREATE',
        entityType: 'planning',
        entityId: targetPlan.id,
        schoolId: selectedSchoolId,
        summary: `Planejamento ${prevYear} copiado para ${selectedYear}`,
      });

      addToast(`Planejamento de ${prevYear} copiado para ${selectedYear}!`, 'success');
      await invalidate();
    } catch (err: any) {
      addToast('Erro ao copiar planejamento anterior: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return {
    auxData,
    permission,
    entriesPermission,
    schoolStatusFilter,
    setSchoolStatusFilter,
    accessibleSchools,
    selectedSchoolId,
    setSelectedSchoolId,
    selectedYear,
    setSelectedYear,
    selectedProgramId,
    setSelectedProgramId,
    plan: planningData?.plan || null,
    activeContractsCount: planningData?.activeContracts?.length || 0,
    metrics,
    isLoading,
    isSaving,
    refetch,
    saveRevenue,
    deleteRevenue,
    saveItem,
    updateItemStatus,
    deleteItem,
    updatePlanStatus,
    importActiveContracts,
    copyFromPreviousYear,
  };
};
