import React, { lazy } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import ProtectedRoute from './components/common/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import { UserRole } from './types';
import { useAuth } from './context/AuthContext';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const FinancialEntries = lazy(() => import('./pages/FinancialEntries'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));
const Login = lazy(() => import('./pages/Login'));
const Help = lazy(() => import('./pages/Help'));
const Schools = lazy(() => import('./pages/Schools'));
const Users = lazy(() => import('./pages/Users'));
const Notifications = lazy(() => import('./pages/Notifications'));
const DocumentSafe = lazy(() => import('./pages/DocumentSafe'));
const BankReconciliation = lazy(() => import('./pages/BankReconciliation'));
const WaitingPage = lazy(() => import('./pages/WaitingPage'));
const GEEPage = lazy(() => import('./pages/GEE'));
const ProgramsGuide = lazy(() => import('./pages/ProgramsGuide'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const Contract = lazy(() => import('./pages/Contract'));
const ValidateReport = lazy(() => import('./pages/ValidateReport'));
const SemesterClosure = lazy(() => import('./pages/SemesterClosure'));
const AnnualPlanning = lazy(() => import('./pages/AnnualPlanning'));
const SupplierPortal = lazy(() => import('./pages/SupplierPortal'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));

const AppRoutes: React.FC = () => {
    const navigate = useNavigate();
    const { currentUser } = useAuth();

    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/" element={
                <LandingPage 
                    onLoginClick={() => navigate(currentUser ? '/dashboard' : '/login')} 
                    onGuideClick={() => navigate('/guide')} 
                />
            } />
            <Route path="/login" element={
                currentUser ? (
                    <Navigate to="/dashboard" replace />
                ) : (
                    <Login 
                        onLogin={() => navigate('/dashboard')} 
                        onBack={() => navigate('/')} 
                    />
                )
            } />
            <Route path="/guide" element={
                <ProgramsGuide onBack={() => navigate('/')} />
            } />
            <Route path="/validate" element={
                <ValidateReport />
            } />

            {/* Private Routes (AppLayout + ProtectedRoute) */}
            <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                <Route path="/dashboard" element={
                    currentUser?.role === UserRole.FORNECEDOR
                        ? <Navigate to="/portal-fornecedor" replace />
                        : <Dashboard user={currentUser!} />
                } />
                <Route path="/portal-fornecedor" element={
                    currentUser?.role === UserRole.FORNECEDOR
                        ? <SupplierPortal user={currentUser!} />
                        : <Navigate to="/dashboard" replace />
                } />
                <Route path="/entries" element={
                    currentUser?.role === UserRole.FORNECEDOR ? (
                        <Navigate to="/portal-fornecedor" replace />
                    ) : (
                        <ProtectedRoute requiredResource="entries">
                            <FinancialEntries user={currentUser!} />
                        </ProtectedRoute>
                    )
                } />
                <Route path="/reports" element={
                    currentUser?.role === UserRole.FORNECEDOR ? (
                        <Navigate to="/portal-fornecedor" replace />
                    ) : (
                        <ProtectedRoute requiredResource="reports">
                            <Reports user={currentUser!} />
                        </ProtectedRoute>
                    )
                } />
                <Route path="/notifications" element={<Notifications user={currentUser!} />} />
                <Route path="/settings" element={<Settings user={currentUser!} />} />
                <Route path="/help" element={<Help user={currentUser!} />} />
                
                {/* Role & Permission Protected Private Routes */}
                <Route path="/reconciliation" element={
                    <ProtectedRoute requiredResource="reconciliation">
                        <BankReconciliation user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/vault" element={
                    <ProtectedRoute requiredResource="vault">
                        <DocumentSafe user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/schools" element={
                    <ProtectedRoute requiredResource="schools">
                        <Schools user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/gee" element={
                    <ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.OPERADOR]}>
                        <GEEPage user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/users" element={
                    <ProtectedRoute allowedRoles={[UserRole.ADMIN]}>
                        <Users user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/audit-logs" element={
                    <ProtectedRoute allowedRoles={[UserRole.ADMIN]}>
                        <AuditLogs user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/fechamento" element={
                    <ProtectedRoute requiredResource="fechamento">
                        <SemesterClosure user={currentUser!} />
                    </ProtectedRoute>
                } />
                <Route path="/planning" element={
                    <ProtectedRoute requiredResource="planning">
                        <AnnualPlanning user={currentUser!} />
                    </ProtectedRoute>
                } />
            </Route>

            {/* Special Waiting / Contract pages */}
            <Route path="/waiting" element={
                <ProtectedRoute>
                    <WaitingPage user={currentUser!} />
                </ProtectedRoute>
            } />
            <Route path="/contract" element={
                <ProtectedRoute>
                    <Contract user={currentUser!} onSigned={() => navigate('/dashboard')} />
                </ProtectedRoute>
            } />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
};

export default AppRoutes;
