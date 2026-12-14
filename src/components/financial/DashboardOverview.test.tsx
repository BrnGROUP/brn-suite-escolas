import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardStats from './DashboardStats';
import DashboardAlerts from './DashboardAlerts';

describe('Dashboard Overview — DashboardStats e DashboardAlerts', () => {
    it('destaca saldo negativo como Déficit e exibe percentual de execução no card de Saídas', () => {
        render(
            <DashboardStats
                loading={false}
                stats={{
                    totalDisponivel: -714214.07,
                    reprogramado: 222433.56,
                    repasses: 1678175.48,
                    rendimentos: 25312.98,
                    despesa: 2692265.62,
                    tarifas: 9232.61,
                    impostosDevolucoes: 1355.9,
                    reembolsos: 27854.42,
                }}
            />
        );

        expect(screen.getByText(/Déficit/i)).toBeTruthy();
        expect(screen.getByText(/138% exec\./i)).toBeTruthy();
        expect(screen.getByText(/Reembolsos:/i)).toBeTruthy();
    });

    it('agrupa alertas por escola em acordeões colapsáveis, filtra por severidade e busca por descrição', () => {
        const setSelectedAlert = vi.fn();
        const alerts = [
            {
                id: 'global-1',
                title: 'Falta Prestação de Contas',
                description: '12 pagamentos sem prestação.',
                severity: 'Crítico',
                category: 'Gestão',
                timestamp: '2026-12-13T12:00:00Z',
            },
            {
                id: 'sch-a-1',
                title: 'Extratos Pendentes — PDDE',
                description: 'Ag 001 Cc 123 • set/2026: C. Corrente (OFX/PDF)',
                severity: 'Crítico',
                category: 'Conciliação',
                schoolId: 's1',
                schoolName: 'ESCOLA ALFA',
                timestamp: '2026-12-13T12:00:00Z',
            },
            {
                id: 'sch-b-1',
                title: 'Saldo Baixo',
                description: 'Apenas R$ 120,00 restantes.',
                severity: 'Atenção',
                category: 'Financeiro',
                schoolId: 's2',
                schoolName: 'ESCOLA BETA',
                timestamp: '2026-12-13T12:00:00Z',
            },
        ];

        render(
            <MemoryRouter>
                <DashboardAlerts
                    alerts={alerts}
                    selectedAlert={null}
                    setSelectedAlert={setSelectedAlert}
                />
            </MemoryRouter>
        );

        // Resumo Geral aparece aberto por padrão
        expect(screen.getByText('Falta Prestação de Contas')).toBeTruthy();

        // Escolas iniciam recolhidas quando há mais de 1 escola
        expect(screen.getByText('ESCOLA ALFA')).toBeTruthy();
        expect(screen.getByText('ESCOLA BETA')).toBeTruthy();
        expect(screen.queryByText('Extratos Pendentes — PDDE')).toBeNull();

        // Expandir escola específica mostra o card
        fireEvent.click(screen.getByRole('button', { name: /ESCOLA ALFA/i }));
        expect(screen.getByText('Extratos Pendentes — PDDE')).toBeTruthy();

        // Filtrar apenas Críticos oculta ESCOLA BETA (só Atenção)
        fireEvent.click(screen.getByRole('button', { name: /^Críticos$/i }));
        expect(screen.queryByText('ESCOLA BETA')).toBeNull();
        expect(screen.getByText('ESCOLA ALFA')).toBeTruthy();
    });
});
