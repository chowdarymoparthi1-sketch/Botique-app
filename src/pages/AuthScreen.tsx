import { useRef, useState } from 'react';
import { Scissors, User, Wrench, Camera, X, Eye, EyeOff, Lock, Mail, Phone } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { Select } from '@/components/ui';

type Role = 'owner' | 'worker';

export default function AuthScreen() {
  const { signIn, signUpOwner, signUpWorker } = useAuth();
  const { show } = useToast();
  const [role, setRole] = useState<Role>('owner');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [busy, setBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [password, setPassword] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [workerMobile, setWorkerMobile] = useState('');
  const [workerType, setWorkerType] = useState('stitching');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) { setPhotoFile(f); setPhotoPreview(URL.createObjectURL(f)); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        const email = role === 'owner' ? ownerEmail : `${workerMobile}@boutique.worker`;
        await signIn(email, password);
      } else {
        if (role === 'owner') {
          await signUpOwner(ownerEmail, password, ownerName);
        } else {
          if (!workerName.trim() || !workerMobile.trim()) { show('Name and mobile are required', 'error'); return; }
          await signUpWorker(workerName, workerMobile, password, workerType, photoFile ?? undefined);
          show('Worker account created!', 'success');
        }
      }
    } catch (err: any) {
      show(err?.message ?? 'Something went wrong', 'error');
    } finally {
      setBusy(false);
    }
  }

  // Worker login uses larger fonts for readability
  const isWorker = role === 'worker';
  const inputCls = isWorker
    ? 'w-full pl-12 pr-4 py-4 rounded-xl border border-dark-border bg-dark-card2 text-white placeholder:text-dark-muted focus:border-gold outline-none text-base'
    : 'w-full pl-11 pr-4 py-3.5 rounded-xl border border-dark-border bg-dark-card2 text-white placeholder:text-dark-muted focus:border-gold outline-none text-sm';
  const labelCls = isWorker ? 'text-base' : 'text-sm';

  return (
    <div className="min-h-screen bg-dark-bg flex flex-col">
      {/* Logo area */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 pt-10 pb-6">
        <div className="w-24 h-24 rounded-full border-2 border-gold/60 flex items-center justify-center mb-4 bg-dark-card">
          <Scissors className="w-12 h-12 text-gold" />
        </div>
        <h1 className="text-2xl font-bold text-gold tracking-widest uppercase">Sairam</h1>
        <p className="text-dark-muted text-sm tracking-widest uppercase mt-0.5">Designer Boutique</p>
        <p className="text-dark-muted text-xs mt-3 text-center">Stitching your dreams with perfection</p>
      </div>

      {/* Card */}
      <div className="bg-dark-card rounded-t-3xl px-6 pt-6 pb-10 border-t border-dark-border">
        <h2 className={`font-bold text-white text-center mb-1 ${isWorker ? 'text-2xl' : 'text-xl'}`}>
          {mode === 'login' ? 'Welcome Back' : 'Create Account'}
        </h2>
        <p className={`text-dark-muted text-center mb-6 ${isWorker ? 'text-base' : 'text-sm'}`}>
          {mode === 'login' ? 'Sign in to continue' : 'Register your account'}
        </p>

        {/* Role tabs */}
        <div className="flex gap-2 mb-5">
          {(['owner', 'worker'] as Role[]).map((r) => (
            <button
              key={r}
              onClick={() => setRole(r)}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-medium transition-all border ${role === r ? 'bg-gold text-black border-gold' : 'bg-transparent text-dark-muted border-dark-border hover:border-gold/40'} ${isWorker ? 'text-base' : 'text-sm'}`}
            >
              {r === 'owner' ? <User className="w-4 h-4" /> : <Wrench className="w-4 h-4" />}
              {r === 'owner' ? 'Owner' : 'Worker'} Login
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === 'signup' && role === 'owner' && (
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-muted" />
              <input placeholder="Owner Name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required
                className={inputCls} />
            </div>
          )}
          {role === 'owner' && (
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-muted" />
              <input type="email" placeholder="Email or Phone" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required
                className={inputCls} />
            </div>
          )}
          {mode === 'signup' && role === 'worker' && (
            <>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-muted" />
                <input placeholder="Worker Name" value={workerName} onChange={(e) => setWorkerName(e.target.value)} required
                  className={inputCls} />
              </div>
              <div className="relative">
                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-muted" />
                <input placeholder="Mobile Number" value={workerMobile} onChange={(e) => setWorkerMobile(e.target.value)} required
                  className={inputCls} />
              </div>
              <div className={isWorker ? 'text-base' : ''}>
                <Select value={workerType} onChange={setWorkerType} options={[
                  { value: 'stitching', label: 'Stitching Worker' },
                  { value: 'maggam',    label: 'Maggam Worker' },
                ]} />
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
              {photoPreview ? (
                <div className="relative inline-block">
                  <img src={photoPreview} alt="preview" className="w-20 h-20 rounded-2xl object-cover border border-dark-border" />
                  <button type="button" onClick={() => { setPhotoFile(null); setPhotoPreview(null); }} className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-0.5"><X className="w-3 h-3" /></button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()} className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl border border-dashed border-dark-border text-dark-muted hover:border-gold/50 transition-colors ${isWorker ? 'text-base' : 'text-sm'}`}>
                  <Camera className="w-5 h-5" /> Upload Profile Photo
                </button>
              )}
            </>
          )}
          {role === 'worker' && mode === 'login' && (
            <div className="relative">
              <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-muted" />
              <input placeholder="Mobile Number" value={workerMobile} onChange={(e) => setWorkerMobile(e.target.value)} required
                className={inputCls} />
            </div>
          )}

          <div className="relative">
            <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 text-dark-muted ${isWorker ? 'w-5 h-5' : 'w-4 h-4'}`} />
            <input
              type={showPass ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={isWorker ? 'w-full pl-12 pr-12 py-4 rounded-xl border border-dark-border bg-dark-card2 text-white placeholder:text-dark-muted focus:border-gold outline-none text-base' : 'w-full pl-11 pr-12 py-3.5 rounded-xl border border-dark-border bg-dark-card2 text-white placeholder:text-dark-muted focus:border-gold outline-none text-sm'}
            />
            <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-4 top-1/2 -translate-y-1/2 text-dark-muted hover:text-gold">
              {showPass ? <EyeOff className={isWorker ? 'w-5 h-5' : 'w-4 h-4'} /> : <Eye className={isWorker ? 'w-5 h-5' : 'w-4 h-4'} />}
            </button>
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`w-full rounded-xl bg-gold text-black font-bold flex items-center justify-center gap-2 hover:bg-gold-500 active:bg-gold-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2 ${isWorker ? 'py-4 text-lg' : 'py-4 text-base'}`}
          >
            {busy ? (
              <span className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
            ) : (
              mode === 'login' ? 'Login →' : role === 'owner' ? 'Create Owner Account' : 'Create Worker Account'
            )}
          </button>
        </form>

        <div className="mt-5 text-center">
          <button
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
            className={`text-dark-muted hover:text-gold transition-colors ${isWorker ? 'text-base' : 'text-sm'}`}
          >
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <span className="text-gold font-medium">{mode === 'login' ? 'Sign Up' : 'Sign In'}</span>
          </button>
        </div>

        <p className="text-center text-dark-muted text-xs mt-5 tracking-widest uppercase font-medium">Sairam Designer Boutique</p>
      </div>
    </div>
  );
}
