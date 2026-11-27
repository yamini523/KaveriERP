import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Factory, KeyRound, ShieldCheck } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

const setupSchema = z.object({
  username: z.string().min(3, 'Minimum 3 characters'),
  full_name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  seed_benchmark: z.boolean(),
});

type LoginForm = z.infer<typeof loginSchema>;
type SetupForm = z.infer<typeof setupSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState('');
  const [setupDoneMessage, setSetupDoneMessage] = useState('');
  const [imgError, setImgError] = useState(false);

  const { data: setupStatus, refetch: refetchSetupStatus, isError: backendOffline } = useQuery({
    queryKey: ['setup-status'],
    queryFn: async () => (await apiClient.get<{ needs_setup: boolean; user_count: number }>('/accounts/setup-status/')).data,
    retry: 1,
  });

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  });

  const setupForm = useForm<SetupForm>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      username: 'admin',
      full_name: 'Plant Administrator',
      email: 'admin@kaverifoods.in',
      password: '',
      seed_benchmark: true,
    },
  });

  const onLoginSubmit = async (values: LoginForm) => {
    setErrorMsg('');
    try {
      await login(values.username, values.password);
      navigate('/');
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Invalid username or password.'));
    }
  };

  const onSetupSubmit = async (values: SetupForm) => {
    setErrorMsg('');
    try {
      await apiClient.post('/accounts/setup/', values);
      setSetupDoneMessage(
        values.seed_benchmark
          ? `Admin '${values.username}' created and benchmark users (10 field salesmen, supervisor, owner) seeded with your chosen password.`
          : `Admin '${values.username}' created. Sign in below.`
      );
      await refetchSetupStatus();
      loginForm.setValue('username', values.username);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Initial setup failed.'));
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Editorial Facility Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-white p-10 relative overflow-hidden">
        <div className="relative z-10">
          <div className="font-display text-2xl font-bold tracking-tight">KaveriERP</div>
          <p className="mt-2 text-sm text-slate-300">
            Kaveri Traditional Foods Pvt. Ltd. · Thanjavur, Tamil Nadu
          </p>
        </div>

        <div className="relative z-10 my-8 rounded-lg overflow-hidden border border-slate-700 bg-slate-800 aspect-[4/3]">
          {!imgError ? (
            <img
              src="/src/assets/images/login_factory_artisan_1795493212013.jpg"
              alt="South Indian food manufacturing line producing murukku trays"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-800 to-slate-900">
              <Factory className="w-12 h-12 text-amber-500 mb-3" />
              <div className="font-display text-lg font-semibold">Order-to-Audit Manufacturing Suite</div>
              <p className="text-sm text-slate-400 mt-1">Tamil Nadu Snack Production Facility</p>
            </div>
          )}
        </div>

        <div className="relative z-10 space-y-2 text-sm text-slate-300">
          <h2 className="font-display text-xl font-semibold text-white text-balance">
            Connected Order-to-Audit Operations for Food Manufacturing
          </h2>
          <p className="text-slate-400 leading-relaxed">
            Unified PostgreSQL & Django REST ledger linking sales verification, BOM batch costing, immutable stock movements, GST invoicing, and collections.
          </p>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8">
          <div className="mb-6">
            <div className="text-xs font-medium text-amber-700 mb-1">
              {setupStatus?.needs_setup ? 'Initial System Setup' : 'Authorized Personnel Sign-In'}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {setupStatus?.needs_setup ? 'Initialize Plant Admin' : 'Sign in to KaveriERP'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {setupStatus?.needs_setup
                ? 'Create the first Admin account and optionally seed the Murukku 200 g benchmark workspace.'
                : 'Enter your ERP credentials to access your role workspace.'}
            </p>
          </div>

          {backendOffline && (
            <div className="mb-4 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Django backend is unreachable at <span className="font-mono">/api/v1</span>. Start the stack with{' '}
              <span className="font-mono font-semibold">docker compose up --build</span>.
            </div>
          )}

          {setupDoneMessage && (
            <div className="mb-4 p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{setupDoneMessage}</span>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-900">
              {errorMsg}
            </div>
          )}

          {setupStatus?.needs_setup ? (
            <form onSubmit={setupForm.handleSubmit(onSetupSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Username</label>
                <input
                  {...setupForm.register('username')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  {...setupForm.register('full_name')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  {...setupForm.register('email')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Password</label>
                <input
                  type="password"
                  {...setupForm.register('password')}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                {setupForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-rose-600">{setupForm.formState.errors.password.message}</p>
                )}
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                <input type="checkbox" {...setupForm.register('seed_benchmark')} className="mt-0.5 rounded border-slate-300" />
                <span>
                  Seed mandatory Murukku 200 g benchmark master data, opening stock, BOM v1.0, and role accounts (10 field salesmen:{' '}
                  <span className="font-mono">salesman_a</span>, <span className="font-mono">salesman_b</span>,{' '}
                  <span className="font-mono">salesman_3</span>–<span className="font-mono">salesman_10</span>,{' '}
                  <span className="font-mono">supervisor</span>, <span className="font-mono">owner</span>)
                </span>
              </label>
              <button
                type="submit"
                disabled={setupForm.formState.isSubmitting}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors disabled:opacity-60"
              >
                {setupForm.formState.isSubmitting ? 'Initializing...' : 'Create Admin & Initialize ERP'}
              </button>
            </form>
          ) : (
            <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                <input
                  {...loginForm.register('username')}
                  placeholder="admin / salesman_a / supervisor / owner"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                {loginForm.formState.errors.username && (
                  <p className="mt-1 text-xs text-rose-600">{loginForm.formState.errors.username.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  {...loginForm.register('password')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                {loginForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-rose-600">{loginForm.formState.errors.password.message}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={loginForm.formState.isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>{loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-500 space-y-1">
            <div className="font-medium text-slate-700">Role Accounts (after benchmark seed):</div>
            <div>
              <span className="font-mono text-slate-700">admin</span> ·{' '}
              <span className="font-mono text-slate-700">salesman_a</span>,{' '}
              <span className="font-mono text-slate-700">salesman_b</span>,{' '}
              <span className="font-mono text-slate-700">salesman_3..10</span> (10 salesmen) ·{' '}
              <span className="font-mono text-slate-700">supervisor</span> ·{' '}
              <span className="font-mono text-slate-700">owner</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
