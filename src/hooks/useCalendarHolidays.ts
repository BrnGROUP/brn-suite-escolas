import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import {
  BuiltInHoliday,
  CalendarHolidayRecord,
  HolidayCategory,
  HolidayScope,
  setCalendarHolidaysCache,
  SUGGESTED_MUNICIPAL_HOLIDAYS_AL,
} from '../lib/holidayCalendar';
import { useToast } from '../context/ToastContext';

export interface SaveCalendarHolidayInput {
  id?: string;
  name: string;
  date: string;
  end_date?: string | null;
  is_recurring: boolean;
  category: HolidayCategory;
  scope: HolidayScope;
  uf?: string | null;
  city?: string | null;
  school_id?: string | null;
  notes?: string | null;
  active?: boolean;
}

export const CALENDAR_HOLIDAYS_QUERY_KEY = ['calendar_holidays'];

/**
 * Fetches all custom calendar holidays/overrides from Supabase and keeps the
 * synchronous in-memory cache updated for printUtils & documentTemplates.
 */
export const useCalendarHolidays = (enabled: boolean = true) => {
  const query = useQuery<CalendarHolidayRecord[]>({
    queryKey: CALENDAR_HOLIDAYS_QUERY_KEY,
    enabled,
    staleTime: 1000 * 60 * 10,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('calendar_holidays')
        .select('*')
        .order('date', { ascending: true });
      if (error) {
        console.error('Error loading calendar_holidays:', error);
        return [];
      }
      return (data || []) as CalendarHolidayRecord[];
    },
  });

  useEffect(() => {
    if (query.data) {
      setCalendarHolidaysCache(query.data);
    }
  }, [query.data]);

  return query;
};

export const useCalendarHolidayMutations = (currentUserId?: string) => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: CALENDAR_HOLIDAYS_QUERY_KEY });
  };

  const saveHoliday = useMutation({
    mutationFn: async (input: SaveCalendarHolidayInput) => {
      const payload: any = {
        name: input.name.trim(),
        date: input.date,
        end_date: input.end_date && input.end_date >= input.date ? input.end_date : null,
        is_recurring: Boolean(input.is_recurring),
        category: input.category,
        scope: input.scope,
        uf: input.scope === 'uf' || input.scope === 'city' ? (input.uf || 'AL').toUpperCase() : null,
        city: input.scope === 'city' ? (input.city || '').trim() || null : null,
        school_id: input.scope === 'school' ? input.school_id || null : null,
        notes: input.notes?.trim() || null,
        active: input.active ?? true,
        is_override_disable: false,
        updated_at: new Date().toISOString(),
      };

      if (input.id) {
        const { error } = await supabase
          .from('calendar_holidays')
          .update(payload)
          .eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('calendar_holidays')
          .insert([{ ...payload, created_by: currentUserId || null }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      invalidate();
      addToast('Data salva no calendário!', 'success');
    },
    onError: (err: any) => addToast('Erro ao salvar data: ' + err.message, 'error'),
  });

  const toggleHolidayActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from('calendar_holidays')
        .update({ active, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      addToast('Status do dia atualizado!', 'success');
    },
    onError: (err: any) => addToast('Erro ao atualizar status: ' + err.message, 'error'),
  });

  const deleteHoliday = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('calendar_holidays').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      addToast('Data removida do calendário.', 'success');
    },
    onError: (err: any) => addToast('Erro ao excluir data: ' + err.message, 'error'),
  });

  const toggleBuiltInHoliday = useMutation({
    mutationFn: async ({
      holiday,
      currentlyDisabled,
    }: {
      holiday: BuiltInHoliday;
      currentlyDisabled: boolean;
    }) => {
      if (currentlyDisabled) {
        // Re-enable built-in holiday by removing its disable override row
        const { error } = await supabase
          .from('calendar_holidays')
          .delete()
          .eq('override_key', holiday.overrideKey);
        if (error) throw error;
      } else {
        // Disable built-in holiday for this year by inserting override row
        const { error } = await supabase
          .from('calendar_holidays')
          .upsert(
            {
              name: `Desativado: ${holiday.name}`,
              date: holiday.date,
              is_recurring: false,
              category: holiday.category,
              scope: holiday.scope,
              uf: holiday.uf || null,
              is_override_disable: true,
              override_key: holiday.overrideKey,
              active: true,
              created_by: currentUserId || null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'override_key' }
          );
        if (error) throw error;
      }
    },
    onSuccess: (_data, vars) => {
      invalidate();
      addToast(
        vars.currentlyDisabled
          ? `Feriado "${vars.holiday.name}" reativado!`
          : `Feriado "${vars.holiday.name}" desativado para este ano.`,
        'info'
      );
    },
    onError: (err: any) => addToast('Erro ao alterar feriado automático: ' + err.message, 'error'),
  });

  const importSuggestedMunicipals = useMutation({
    mutationFn: async ({
      existingRecords,
      citiesFilter,
    }: {
      existingRecords: CalendarHolidayRecord[];
      citiesFilter?: string[];
    }) => {
      const existingFingerprints = new Set(
        existingRecords
          .filter((r) => !r.is_override_disable && r.scope === 'city')
          .map((r) => `${(r.city || '').trim().toUpperCase()}::${String(r.date).slice(5, 10)}`)
      );

      const citySet = citiesFilter?.length
        ? new Set(citiesFilter.map((c) => c.trim().toUpperCase()))
        : null;

      const year = new Date().getFullYear();
      const toInsert = SUGGESTED_MUNICIPAL_HOLIDAYS_AL.filter((item) => {
        if (citySet && !citySet.has(item.city.trim().toUpperCase())) return false;
        const fp = `${item.city.trim().toUpperCase()}::${item.mmdd}`;
        return !existingFingerprints.has(fp);
      }).map((item) => ({
        name: item.name,
        date: `${year}-${item.mmdd}`,
        end_date: null,
        is_recurring: true,
        category: 'municipal' as HolidayCategory,
        scope: 'city' as HolidayScope,
        uf: item.uf,
        city: item.city,
        school_id: null,
        is_override_disable: false,
        active: true,
        notes: 'Importado da base sugerida de feriados municipais (AL). Revise conforme decreto local.',
        created_by: currentUserId || null,
      }));

      if (toInsert.length === 0) return 0;

      const { error } = await supabase.from('calendar_holidays').insert(toInsert);
      if (error) throw error;
      return toInsert.length;
    },
    onSuccess: (count) => {
      invalidate();
      if (count === 0) {
        addToast('Todos os feriados municipais sugeridos já estão cadastrados!', 'info');
      } else {
        addToast(`${count} feriado(s) municipal(is) de Alagoas importado(s) com sucesso!`, 'success');
      }
    },
    onError: (err: any) => addToast('Erro ao importar feriados municipais: ' + err.message, 'error'),
  });

  return {
    saveHoliday,
    toggleHolidayActive,
    deleteHoliday,
    toggleBuiltInHoliday,
    importSuggestedMunicipals,
  };
};
