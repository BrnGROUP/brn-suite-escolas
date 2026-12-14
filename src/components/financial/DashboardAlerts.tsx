import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../common/Button';

interface DashboardAlertsProps {
    alerts: any[];
    selectedAlert: any | null;
    setSelectedAlert: (alert: any | null) => void;
}

const getSeverityRank = (severity?: string): number => {
    const s = String(severity || '').toLowerCase();
    if (s.includes('crítico') || s.includes('critico')) return 0;
    if (s.includes('médio') || s.includes('medio')) return 1;
    return 2;
};

const isCriticalSeverity = (severity?: string): boolean => getSeverityRank(severity) === 0;

const getActionTarget = (alert: any): { route: string; label: string; icon: string } => {
    switch (alert?.category) {
        case 'Conciliação':
            return { route: '/reconciliation', label: 'Ir para Conciliação Bancária', icon: 'account_balance' };
        case 'Gestão':
            return { route: '/reports', label: 'Ir para Prestação de Contas', icon: 'description' };
        case 'Financeiro':
        case 'Auditoria':
            return { route: '/entries', label: 'Ir para Lançamentos', icon: 'receipt_long' };
        case 'Sistema':
            return { route: '/users', label: 'Ir para Usuários', icon: 'group' };
        default:
            return { route: '/notifications', label: 'Ir para Central de Notificações', icon: 'notifications' };
    }
};

const DashboardAlerts: React.FC<DashboardAlertsProps> = ({ alerts, selectedAlert, setSelectedAlert }) => {
    const navigate = useNavigate();
    const [activeAlertTab, setActiveAlertTab] = useState<'Tudo' | 'Auditoria' | 'Gestão' | 'Financeiro' | 'Sistema' | 'Conciliação'>('Tudo');
    const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning'>('all');
    const [alertSearch, setAlertSearch] = useState('');
    const [expandedSchools, setExpandedSchools] = useState<Record<string, boolean>>({});
    const [allExpanded, setAllExpanded] = useState(false);

    const filtered = useMemo(() => {
        const searchNorm = alertSearch.trim().toLowerCase();
        return alerts
            .filter((a: any) => activeAlertTab === 'Tudo' || a.category === activeAlertTab)
            .filter((a: any) => {
                if (severityFilter === 'critical') return isCriticalSeverity(a.severity);
                if (severityFilter === 'warning') return !isCriticalSeverity(a.severity);
                return true;
            })
            .filter((a: any) => {
                if (!searchNorm) return true;
                const haystack = `${a.schoolName || ''} ${a.title || ''} ${a.description || ''} ${a.category || ''}`.toLowerCase();
                return haystack.includes(searchNorm);
            })
            .sort((a: any, b: any) => getSeverityRank(a.severity) - getSeverityRank(b.severity));
    }, [alerts, activeAlertTab, severityFilter, alertSearch]);

    const { globalAlerts, schoolGroups } = useMemo(() => {
        const globals: any[] = [];
        const bySchool: Record<string, any[]> = {};

        filtered.forEach((a: any) => {
            if (!a.schoolName || a.schoolName === 'Geral' || a.schoolName === 'Sistema') {
                globals.push(a);
            } else {
                if (!bySchool[a.schoolName]) bySchool[a.schoolName] = [];
                bySchool[a.schoolName]!.push(a);
            }
        });

        const sortedGroups = Object.entries(bySchool)
            .map(([schoolName, schoolAlerts]) => {
                const criticalCount = schoolAlerts.filter((a) => isCriticalSeverity(a.severity)).length;
                const warningCount = schoolAlerts.length - criticalCount;
                return { schoolName, schoolAlerts, criticalCount, warningCount };
            })
            .sort((a, b) => {
                if (b.criticalCount !== a.criticalCount) return b.criticalCount - a.criticalCount;
                if (b.schoolAlerts.length !== a.schoolAlerts.length) return b.schoolAlerts.length - a.schoolAlerts.length;
                return a.schoolName.localeCompare(b.schoolName);
            });

        return { globalAlerts: globals, schoolGroups: sortedGroups };
    }, [filtered]);

    const isSchoolOpen = (schoolName: string): boolean => {
        if (alertSearch.trim().length > 0 || schoolGroups.length === 1) return true;
        if (expandedSchools[schoolName] !== undefined) return expandedSchools[schoolName]!;
        return allExpanded;
    };

    const toggleSchool = (schoolName: string) => {
        setExpandedSchools((prev) => ({
            ...prev,
            [schoolName]: !isSchoolOpen(schoolName),
        }));
    };

    const toggleExpandAll = () => {
        const next = !allExpanded;
        setAllExpanded(next);
        setExpandedSchools({});
    };

    const handleExportCSV = () => {
        if (filtered.length === 0) return;
        const headers = ['Data', 'Escola', 'Categoria', 'Severidade', 'Título', 'Descrição'];
        const rows = filtered.map((a) => [
            new Date(a.timestamp).toLocaleString('pt-BR'),
            `"${a.schoolName ? `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${a.schoolName.toUpperCase()}` : 'Geral'}"`,
            a.category,
            a.severity,
            `"${String(a.title || '').replace(/"/g, '""')}"`,
            `"${String(a.description || '').replace(/"/g, '""')}"`
        ]);

        const csvContent = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
        const BOM = '\uFEFF';
        const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `relatorio_alertas_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleExportPDF = () => {
        if (filtered.length === 0) return;

        const exportGroups: Record<string, any[]> = {};
        if (globalAlerts.length > 0) exportGroups['Geral'] = globalAlerts;
        schoolGroups.forEach((g) => {
            exportGroups[g.schoolName] = g.schoolAlerts;
        });

        const html = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Relatório de Alertas</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
                body { font-family: 'Inter', sans-serif; padding: 40px; color: #0f172a; background: #fff; }
                h1 { font-size: 24px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 5px; color: #0f172a; }
                p.subtitle { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin-bottom: 40px; }
                .school-group { margin-bottom: 40px; }
                .school-title { font-size: 14px; font-weight: 900; text-transform: uppercase; border-bottom: 2px solid #0f172a; padding-bottom: 5px; margin-bottom: 15px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 10px; }
                th { text-align: left; padding: 10px; background: #f8fafc; font-weight: 900; text-transform: uppercase; color: #475569; border-bottom: 2px solid #e2e8f0; }
                td { padding: 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
                .severity-critico { color: #dc2626; font-weight: bold; }
                .severity-medio, .severity-atencao { color: #d97706; font-weight: bold; }
                .meta { font-size: 8px; color: #94a3b8; font-family: monospace; white-space: nowrap; }
                .title { font-weight: bold; margin-bottom: 4px; font-size: 11px; }
                .desc { color: #475569; }
                @media print {
                    body { padding: 0; }
                    .no-print { display: none; }
                }
            </style>
        </head>
        <body>
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px;">
                <div>
                    <h1>Relatório de Alertas</h1>
                    <p class="subtitle">Categoria: ${activeAlertTab} | Busca: ${alertSearch || 'Todas'}</p>
                </div>
                <div style="text-align: right;">
                    <p style="font-size: 10px; font-weight: bold; margin: 0;">EMITIDO EM</p>
                    <p style="font-size: 14px; font-weight: 900; margin: 0;">${new Date().toLocaleDateString('pt-BR')}</p>
                    <p style="font-size: 10px; color: #64748b; margin: 0;">${new Date().toLocaleTimeString('pt-BR')}</p>
                </div>
            </div>

            ${Object.entries(exportGroups).map(([schoolName, schoolAlerts]) => `
                <div class="school-group text-left">
                    <div class="school-title">${schoolName !== 'Geral' ? `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${schoolName.toUpperCase()}` : 'Geral'} <span style="color: #64748b; font-size: 10px; margin-left: 10px;">(${schoolAlerts.length} alertas)</span></div>
                    <table style="width: 100%;">
                        <thead>
                            <tr>
                                <th style="width: 80px;">Grau</th>
                                <th style="width: 100px;">Categoria</th>
                                <th>Alerta / Detalhamento</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${schoolAlerts.map((alert) => `
                                <tr>
                                    <td class="${isCriticalSeverity(alert.severity) ? 'severity-critico' : 'severity-medio'}">${alert.severity}</td>
                                    <td style="font-weight: bold; color: #64748b;">${alert.category}</td>
                                    <td>
                                        <div class="title">${alert.title}</div>
                                        <div class="desc">${alert.description}</div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `).join('')}

            <div class="no-print" style="margin-top: 40px; display: flex; gap: 10px; justify-content: center;">
                <button onclick="window.print()" style="background: #0f172a; color: white; padding: 12px 24px; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">Imprimir / Salvar PDF</button>
                <button onclick="window.close()" style="background: #ef4444; color: white; padding: 12px 24px; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">Fechar</button>
            </div>
        </body>
        </html>
        `;

        const w = window.open('', '_blank');
        if (w) {
            w.document.write(html);
            w.document.close();
        }
    };

    const renderCompactCard = (alert: any) => {
        const isCritical = isCriticalSeverity(alert.severity);
        return (
            <button
                key={alert.id}
                type="button"
                onClick={() => setSelectedAlert(alert)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 group ${
                    isCritical
                        ? 'bg-red-500/[0.04] border-red-500/20 hover:border-red-500/45 hover:bg-red-500/[0.08]'
                        : 'bg-amber-500/[0.04] border-amber-500/20 hover:border-amber-500/45 hover:bg-amber-500/[0.08]'
                }`}
            >
                <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isCritical ? 'bg-red-500/15 text-red-400' : 'bg-amber-500/15 text-amber-400'
                    }`}
                >
                    <span className="material-symbols-outlined text-[18px]">
                        {isCritical ? 'error' : 'warning'}
                    </span>
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                        <h4 className="text-white font-bold text-xs leading-snug truncate group-hover:text-primary transition-colors" title={alert.title}>
                            {alert.title}
                        </h4>
                        <span
                            className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border shrink-0 ${
                                isCritical
                                    ? 'text-red-300 bg-red-500/10 border-red-500/25'
                                    : 'text-amber-300 bg-amber-500/10 border-amber-500/25'
                            }`}
                        >
                            {alert.severity}
                        </span>
                    </div>
                    <p className="text-slate-400 text-[11px] mt-1 leading-relaxed line-clamp-2" title={alert.description}>
                        {alert.description}
                    </p>
                </div>

                <span className="material-symbols-outlined text-slate-600 group-hover:text-primary text-base self-center shrink-0 transition-colors">
                    chevron_right
                </span>
            </button>
        );
    };

    const actionTarget = selectedAlert ? getActionTarget(selectedAlert) : null;

    return (
        <section className="bg-card-dark border border-border-dark rounded-2xl flex flex-col overflow-hidden">
            {/* Header Row 1: Title + Category Tabs */}
            <div className="flex flex-col lg:flex-row border-b border-border-dark bg-[#111a22]">
                <div className="px-5 py-3.5 flex items-center gap-2 border-b lg:border-b-0 lg:border-r border-border-dark/60 shrink-0">
                    <span className="material-symbols-outlined text-primary text-[20px]">notification_important</span>
                    <span className="text-xs font-black text-white uppercase tracking-widest whitespace-nowrap">
                        Alertas do Sistema
                    </span>
                </div>

                <div className="flex-1 flex overflow-x-auto scrollbar-hide">
                    {(['Tudo', 'Auditoria', 'Gestão', 'Financeiro', 'Sistema', 'Conciliação'] as const).map((tab) => {
                        const count = tab === 'Tudo' ? alerts.length : alerts.filter((a: any) => a.category === tab).length;
                        const isActive = activeAlertTab === tab;
                        return (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setActiveAlertTab(tab)}
                                className={`px-4 py-3.5 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all border-b-2 whitespace-nowrap ${
                                    isActive
                                        ? 'text-primary border-primary bg-primary/5'
                                        : 'text-slate-500 border-transparent hover:text-slate-300'
                                }`}
                            >
                                <span>{tab}</span>
                                {count > 0 && (
                                    <span
                                        className={`px-1.5 py-0.5 rounded-full text-[9px] leading-none ${
                                            tab === 'Auditoria' || tab === 'Gestão' || tab === 'Conciliação'
                                                ? 'bg-red-500/90 text-white'
                                                : 'bg-slate-700 text-slate-200'
                                        }`}
                                    >
                                        {count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Header Row 2: Severity Filter + Search + Expand/Export Controls */}
            <div className="px-5 py-3 border-b border-white/5 bg-black/15 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                    <div
                        role="group"
                        aria-label="Filtrar alertas por severidade"
                        className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-white/5 border border-white/10"
                    >
                        {[
                            { id: 'all' as const, label: 'Todos' },
                            { id: 'critical' as const, label: 'Críticos' },
                            { id: 'warning' as const, label: 'Atenção' },
                        ].map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setSeverityFilter(opt.id)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                    severityFilter === opt.id
                                        ? opt.id === 'critical'
                                            ? 'bg-red-500 text-white'
                                            : opt.id === 'warning'
                                                ? 'bg-amber-500 text-slate-950'
                                                : 'bg-white text-slate-950'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {schoolGroups.length > 1 && !alertSearch.trim() && (
                        <button
                            type="button"
                            onClick={toggleExpandAll}
                            className="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase tracking-wider text-slate-300 inline-flex items-center gap-1 transition-colors"
                        >
                            <span className="material-symbols-outlined text-sm">
                                {allExpanded ? 'unfold_less' : 'unfold_more'}
                            </span>
                            {allExpanded ? 'Recolher Escolas' : `Expandir Escolas (${schoolGroups.length})`}
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 flex-1 sm:flex-none justify-end">
                    <div className="relative flex-1 sm:w-64">
                        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm">
                            search
                        </span>
                        <input
                            type="text"
                            placeholder="Buscar escola, programa ou alerta..."
                            value={alertSearch}
                            onChange={(e) => setAlertSearch(e.target.value)}
                            className="w-full h-8 bg-white/5 border border-white/10 rounded-xl pl-8 pr-3 text-[11px] font-medium text-white placeholder:text-slate-500 outline-none focus:border-primary"
                        />
                    </div>

                    {filtered.length > 0 && (
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={handleExportPDF}
                                title="Baixar PDF de Alertas"
                                className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 transition-all inline-flex items-center justify-center"
                            >
                                <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportCSV}
                                title="Baixar Excel/CSV de Alertas"
                                className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 transition-all inline-flex items-center justify-center"
                            >
                                <span className="material-symbols-outlined text-[16px]">grid_on</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Alerts Body */}
            <div className="p-5">
                {alerts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-14 text-slate-500 opacity-75">
                        <span className="material-symbols-outlined text-5xl mb-3 text-emerald-500/60">check_circle</span>
                        <p className="font-bold uppercase tracking-widest text-[11px]">Tudo em dia! Nenhum alerta pendente.</p>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-slate-500">
                        <span className="material-symbols-outlined text-3xl mb-2">search_off</span>
                        <p className="text-[10px] font-black uppercase tracking-widest">Nenhum alerta encontrado com este filtro.</p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-5">
                        {/* Global Alerts (Always Expanded at Top) */}
                        {globalAlerts.length > 0 && (
                            <div className="flex flex-col gap-2.5">
                                <div className="flex items-center gap-2 px-1">
                                    <div className="w-1 h-3.5 bg-primary rounded-full" />
                                    <span className="text-[11px] font-black text-white uppercase tracking-widest">
                                        Resumo Geral
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-bold bg-white/5 px-2 py-0.5 rounded-full">
                                        {globalAlerts.length}
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                                    {globalAlerts.map(renderCompactCard)}
                                </div>
                            </div>
                        )}

                        {/* School Groups as Collapsible Accordions */}
                        {schoolGroups.length > 0 && (
                            <div className="flex flex-col gap-2">
                                {globalAlerts.length > 0 && (
                                    <div className="flex items-center gap-2 px-1 pt-1">
                                        <div className="w-1 h-3.5 bg-slate-500 rounded-full" />
                                        <span className="text-[11px] font-black text-slate-300 uppercase tracking-widest">
                                            Por Escola ({schoolGroups.length})
                                        </span>
                                    </div>
                                )}

                                {schoolGroups.map(({ schoolName, schoolAlerts, criticalCount, warningCount }) => {
                                    const open = isSchoolOpen(schoolName);
                                    return (
                                        <div
                                            key={schoolName}
                                            className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => toggleSchool(schoolName)}
                                                aria-expanded={open}
                                                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors text-left"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <span className="material-symbols-outlined text-slate-400 text-lg shrink-0">
                                                        {open ? 'expand_more' : 'chevron_right'}
                                                    </span>
                                                    <span className="text-xs font-black text-white uppercase tracking-wide truncate">
                                                        {schoolName}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    {criticalCount > 0 && (
                                                        <span className="px-2 py-0.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-[10px] font-black">
                                                            {criticalCount} Crítico{criticalCount > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                    {warningCount > 0 && (
                                                        <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-black">
                                                            {warningCount} Atenção
                                                        </span>
                                                    )}
                                                </div>
                                            </button>

                                            {open && (
                                                <div className="px-4 pb-4 pt-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 border-t border-white/5">
                                                    {schoolAlerts.map(renderCompactCard)}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Alert Detail Modal */}
            {selectedAlert && actionTarget && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-[#1e293b] border border-[#334155] w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className={`h-1.5 w-full ${isCriticalSeverity(selectedAlert.severity) ? 'bg-red-500' : 'bg-amber-500'}`} />
                        <div className="p-6 md:p-7">
                            <div className="flex justify-between items-start gap-4 mb-5">
                                <div className={`p-3 rounded-2xl ${isCriticalSeverity(selectedAlert.severity) ? 'bg-red-500/10 text-red-400' : 'bg-amber-500/10 text-amber-400'}`}>
                                    <span className="material-symbols-outlined text-2xl">
                                        {isCriticalSeverity(selectedAlert.severity) ? 'error' : 'warning'}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedAlert(null)}
                                    className="p-2 hover:bg-white/5 rounded-full text-slate-400 hover:text-white transition-all"
                                >
                                    <span className="material-symbols-outlined">close</span>
                                </button>
                            </div>

                            <div className="space-y-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span
                                        className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${
                                            isCriticalSeverity(selectedAlert.severity)
                                                ? 'text-red-300 border-red-400/30 bg-red-500/10'
                                                : 'text-amber-300 border-amber-400/30 bg-amber-500/10'
                                        }`}
                                    >
                                        Alerta {selectedAlert.severity}
                                    </span>
                                    <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/10">
                                        {selectedAlert.category}
                                    </span>
                                    {selectedAlert.schoolName && selectedAlert.schoolName !== 'Geral' && (
                                        <span className="text-[10px] font-bold text-slate-400 uppercase truncate">
                                            • {selectedAlert.schoolName}
                                        </span>
                                    )}
                                </div>

                                <h3 className="text-xl font-black text-white leading-tight">
                                    {selectedAlert.title}
                                </h3>

                                <p className="text-slate-300 text-sm leading-relaxed bg-[#0f172a]/60 p-4 rounded-2xl border border-[#334155]/60">
                                    {selectedAlert.description}
                                </p>

                                <div className="pt-3 flex flex-col sm:flex-row gap-2.5">
                                    <Button
                                        onClick={() => {
                                            setSelectedAlert(null);
                                            navigate(actionTarget.route);
                                        }}
                                        className="flex-1"
                                        size="md"
                                        icon={actionTarget.icon}
                                    >
                                        {actionTarget.label}
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        onClick={() => setSelectedAlert(null)}
                                        size="md"
                                    >
                                        Fechar
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};

export default DashboardAlerts;
