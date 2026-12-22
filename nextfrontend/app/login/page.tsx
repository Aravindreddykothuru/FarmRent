'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tractor, Loader2, Eye, EyeOff, ShieldCheck, Navigation, Languages, Mail, Lock, AlertCircle, Smartphone, KeyRound, IndianRupee } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { LanguageQuickBar, NeedHelpButton } from '@/components/AuthAssist';
import { OtpInput, PhoneField, usePhoneOtp, isIndianMobile, OTP_LENGTH } from '@/components/PhoneOtp';
const loginSchema = z.object({
    email:    z.string().email({ message: 'Enter a valid email address' }),
    password: z.string().min(1, { message: 'Password is required' }),
});
type LoginFormValues = z.infer<typeof loginSchema>;

function isSafeRedirect(path: string): boolean {
    return path.startsWith('/') && !path.startsWith('//') && !path.includes(':');
}

function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { login, loginWithToken } = useAuth();
    const { t } = useLanguage();
    const [showPass, setShowPass] = useState(false);

    // Two ways in, side by side: the password this screen has always taken, and a code by SMS.
    const [mode, setMode] = useState<'password' | 'otp'>('password');
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const otpFlow = usePhoneOtp('login');

    const goAfterLogin = (role: string) => {
        const next = searchParams.get('next') ?? '';
        if (next && isSafeRedirect(next)) { router.push(next); return; }
        if (role === 'owner') router.push('/dashboard/owner');
        else if (role === 'admin') router.push('/dashboard/admin');
        else router.push('/dashboard/farmer');
    };

    const submitOtp = async (code: string) => {
        const result = await otpFlow.verify<{ token: string; user: { role: string } }>(phone, code);
        if (!result) { setOtp(''); return; }
        loginWithToken(result.token, result.user as never);
        toast.success(t('auth.loginSuccess'));
        goAfterLogin(result.user.role);
    };

    const FEATURES = [
        { icon: Tractor,     text: t('auth.feature1') },
        { icon: Navigation,  text: t('auth.feature2') },
        { icon: ShieldCheck, text: t('auth.feature3') },
        { icon: Languages,   text: t('auth.feature4') },
    ];

    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginFormValues>({
        resolver: zodResolver(loginSchema),
    });

    const onSubmit = async (data: LoginFormValues) => {
        try {
            const { role } = await login(data.email, data.password);
            toast.success(t('auth.loginSuccess'));
            goAfterLogin(role);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : t('auth.loginFailed'));
        }
    };

    // Shared control styles. Every control keeps the 48px / 16px floor: farmers on phones, often over rural 3G.
    const labelCls = 'mb-2 flex items-center gap-2 text-base font-medium text-ink';
    const inputCls = (bad: boolean) =>
        `h-12 rounded-[10px] border-ink/15 bg-paper-card text-base text-ink placeholder:text-ink-3 focus-visible:ring-field ${bad ? 'border-[#b4533a]' : ''}`;
    const tabCls = (active: boolean) =>
        `flex h-12 items-center justify-center gap-2 rounded-[10px] border text-base font-medium transition-colors duration-150 ${
            active
                ? 'border-field bg-field-soft text-field ring-1 ring-field'
                : 'border-ink/15 bg-paper-card text-ink-2 hover:border-ink/30 hover:text-ink'
        }`;
    const primaryCls = 'h-14 w-full rounded-[10px] text-lg font-medium';
    const errorCls = 'mt-2 flex items-center gap-1.5 text-sm text-[#9b3b2a]';

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-paper text-ink">
            <div className="mx-auto grid w-full max-w-screen-xl items-center gap-10 px-4 py-10 lg:min-h-[calc(100vh-4rem)] lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-16 lg:px-8 lg:py-16">

                {/* ── Intro ─────────────────────────────────────────────── */}
                <div className="max-w-xl">
                    <h1 className="text-[40px] font-medium leading-[1.05] tracking-[-0.02em] text-ink sm:text-5xl lg:text-[56px]">
                        {t('auth.welcomeBack')}
                    </h1>
                    <p className="mt-4 text-lg text-ink-2">
                        {t('auth.signInSubtitle')}
                    </p>

                    {/* The feature list is desktop-only: on a phone it would push the form below the fold. */}
                    <ul className="mt-10 hidden space-y-4 lg:block">
                        {FEATURES.map(f => (
                            <li key={f.text} className="flex items-center gap-3 text-base text-ink-2">
                                <f.icon className="h-[18px] w-[18px] flex-shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                                {f.text}
                            </li>
                        ))}
                    </ul>
                </div>

                {/* ── Form card ─────────────────────────────────────────── */}
                <div className="w-full rounded-2xl border border-ink/10 bg-paper-card p-5 shadow-[0_24px_48px_-32px_rgba(31,27,22,0.3)] sm:p-8">
                    {/* Language — kept at the top, since a farmer who cannot read this page
                        needs to switch before anything else on it makes sense. */}
                    <LanguageQuickBar next="/login" />

                    {/* Two ways in, shown side by side rather than one hidden behind a link. */}
                    <div className="mb-6 grid grid-cols-2 gap-2" role="tablist" aria-label={t('auth.signIn')}>
                        <button
                            type="button" role="tab" suppressHydrationWarning
                            aria-selected={mode === 'password'}
                            onClick={() => setMode('password')}
                            className={tabCls(mode === 'password')}
                        >
                            <KeyRound className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                            {t('auth.password')}
                        </button>
                        <button
                            type="button" role="tab" suppressHydrationWarning
                            aria-selected={mode === 'otp'}
                            onClick={() => setMode('otp')}
                            className={tabCls(mode === 'otp')}
                        >
                            <Smartphone className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                            {t('auth.loginWithOtp')}
                        </button>
                    </div>

                    {mode === 'otp' ? (
                        <div className="space-y-5">
                            <div>
                                <Label htmlFor="otp-phone" className={labelCls}>
                                    <Smartphone className="h-5 w-5 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                                    {t('auth.phone')}
                                </Label>
                                <PhoneField
                                    id="otp-phone"
                                    value={phone}
                                    onChange={v => { setPhone(v); otpFlow.reset(); setOtp(''); }}
                                    disabled={otpFlow.sent}
                                    invalid={phone.length > 0 && !isIndianMobile(phone)}
                                />
                                {phone.length > 0 && !isIndianMobile(phone) && (
                                    <p className={errorCls}>
                                        <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                                        {t('auth.enterTenDigits')}
                                    </p>
                                )}
                            </div>

                            {otpFlow.sent && (
                                <div>
                                    <Label className="mb-2 block text-base font-medium text-ink">{t('auth.enterOtp')}</Label>
                                    <OtpInput
                                        value={otp}
                                        onChange={setOtp}
                                        onComplete={submitOtp}
                                        disabled={otpFlow.verifying}
                                        invalid={!!otpFlow.error}
                                        autoFocus
                                    />
                                    {otpFlow.devOtp && (
                                        <p className="mt-2 text-sm text-earth">Dev code: <span className="font-mono">{otpFlow.devOtp}</span></p>
                                    )}
                                </div>
                            )}

                            {otpFlow.error && (
                                <p className={errorCls} role="alert">
                                    <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                                    {otpFlow.error}
                                </p>
                            )}

                            {!otpFlow.sent ? (
                                <Button
                                    type="button"
                                    onClick={() => otpFlow.send(phone)}
                                    disabled={!isIndianMobile(phone) || otpFlow.sending}
                                    className={primaryCls}
                                >
                                    {otpFlow.sending && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                                    {t('auth.sendOtp')}
                                </Button>
                            ) : (
                                <>
                                    <Button
                                        type="button"
                                        onClick={() => submitOtp(otp)}
                                        disabled={otp.length !== OTP_LENGTH || otpFlow.verifying}
                                        className={primaryCls}
                                    >
                                        {otpFlow.verifying && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                                        {t('auth.verify')}
                                    </Button>
                                    <button
                                        type="button"
                                        suppressHydrationWarning
                                        onClick={() => { setOtp(''); otpFlow.send(phone); }}
                                        disabled={otpFlow.secondsLeft > 0 || otpFlow.sending}
                                        className="h-11 w-full text-base text-field hover:text-field-hover hover:underline disabled:text-ink-3 disabled:no-underline"
                                    >
                                        {otpFlow.secondsLeft > 0
                                            ? t('auth.resendIn', { seconds: otpFlow.secondsLeft })
                                            : t('auth.resendOtp')}
                                    </button>
                                </>
                            )}
                        </div>
                    ) : (
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                        <div>
                            <Label htmlFor="email" className={labelCls}>
                                <Mail className="h-5 w-5 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                                {t('auth.email')}
                            </Label>
                            <Input
                                id="email"
                                type="email"
                                inputMode="email"
                                autoComplete="email"
                                placeholder="you@example.com"
                                aria-invalid={!!errors.email}
                                {...register('email')}
                                className={inputCls(!!errors.email)}
                            />
                            {errors.email && (
                                <p className={errorCls}>
                                    <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                                    {errors.email.message}
                                </p>
                            )}
                        </div>

                        <div>
                            <Label htmlFor="password" className={labelCls}>
                                <Lock className="h-5 w-5 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                                {t('auth.password')}
                            </Label>
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPass ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    placeholder="Your password"
                                    aria-invalid={!!errors.password}
                                    {...register('password')}
                                    className={`${inputCls(!!errors.password)} pr-14`}
                                />
                                <button
                                    type="button"
                                    suppressHydrationWarning
                                    aria-label={showPass ? 'Hide password' : 'Show password'}
                                    onClick={() => setShowPass(v => !v)}
                                    className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-ink-3 transition-colors duration-150 hover:text-ink"
                                >
                                    {showPass ? <EyeOff className="h-5 w-5" strokeWidth={1.5} /> : <Eye className="h-5 w-5" strokeWidth={1.5} />}
                                </button>
                            </div>
                            {errors.password && (
                                <p className={errorCls}>
                                    <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                                    {errors.password.message}
                                </p>
                            )}
                            <Link
                                href="/forgot-password"
                                className="mt-2 inline-flex h-11 items-center text-base text-field hover:text-field-hover hover:underline"
                            >
                                {t('auth.forgotPassword')}
                            </Link>
                        </div>

                        <Button type="submit" className={primaryCls} disabled={isSubmitting}>
                            {isSubmitting
                                ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t('auth.signingIn')}</>
                                : t('auth.signIn')}
                        </Button>
                    </form>
                    )}

                    {/* Divider */}
                    <div className="my-6 flex items-center gap-3">
                        <div className="h-px flex-1 bg-ink/10" />
                        <span className="text-base text-ink-2">{t('auth.noAccount')}</span>
                        <div className="h-px flex-1 bg-ink/10" />
                    </div>

                    {/* Register links — stacked, so the labels never wrap word by word in the narrow form */}
                    <div className="grid grid-cols-1 gap-3">
                        {[
                            { href: '/register?role=farmer', icon: Tractor,     title: t('auth.rentEquipment'), sub: t('auth.registerFarmer') },
                            { href: '/register?role=owner',  icon: IndianRupee, title: t('auth.listEquipment'), sub: t('auth.registerOwner') },
                        ].map(c => (
                            <Link key={c.href} href={c.href}
                                className="flex min-h-[64px] items-center gap-3 rounded-xl border border-ink/15 bg-paper-card px-4 py-3 transition-colors duration-150 hover:border-ink/30 hover:bg-paper-raised">
                                <c.icon className="h-5 w-5 flex-shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                                <span className="text-left">
                                    <span className="block text-base font-medium text-ink">{c.title}</span>
                                    <span className="block text-base text-ink-2">{c.sub}</span>
                                </span>
                            </Link>
                        ))}
                    </div>

                    <NeedHelpButton />
                </div>
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={
            <div className="flex min-h-screen items-center justify-center bg-paper">
                <Loader2 className="h-6 w-6 animate-spin text-ink-2" />
            </div>
        }>
            <LoginForm />
        </Suspense>
    );
}
