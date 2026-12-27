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
import { Tractor, Loader2, Eye, EyeOff, ShieldCheck, MapPin, Bell, AlertCircle, Smartphone, KeyRound, Sprout } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { AUTH, LanguageQuickBar, NeedHelpButton } from '@/components/AuthAssist';
import { OtpInput, PhoneField, usePhoneOtp, isIndianMobile, OTP_LENGTH } from '@/components/PhoneOtp';
import PhotoBackdrop from '@/components/PhotoBackdrop';
import { BACKDROPS } from '@/lib/photos';
import { cn } from '@/lib/utils';

const loginSchema = z.object({
    email:    z.string().email({ message: 'Enter a valid email address' }),
    password: z.string().min(1, { message: 'Password is required' }),
});
type LoginFormValues = z.infer<typeof loginSchema>;

function isSafeRedirect(path: string): boolean {
    return path.startsWith('/') && !path.startsWith('//') && !path.includes(':');
}

function FieldError({ message }: { message?: string }) {
    if (!message) return null;
    return (
        <p className={AUTH.error}>
            <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            {message}
        </p>
    );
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

    // Only what the product does today. (The old list also claimed "500+ machines" and "2,000+ farmers",
    // which the live listings don't support yet.)
    const FEATURES = [
        { icon: MapPin,      text: t('auth.feature2') },
        { icon: ShieldCheck, text: t('auth.feature3') },
        { icon: Bell,        text: t('register.ownerPerk4') },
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

    const phoneInvalid = phone.length > 0 && !isIndianMobile(phone);

    return (
        /*
         * A welcome line and the sign-in card over a photograph of a tractor at sunset.
         *
         * next/image serves the photo sized for the screen, so a phone on rural 3G gets a small file. The card
         * is see-through, frosted only on laptops (a blur behind a form makes cheap phones stutter while typing).
         * The bottom padding leaves room for the footer's photo to dissolve up into this one.
         */
        <div className="on-dark relative isolate min-h-screen overflow-x-hidden bg-farm-night pt-16 [clip-path:inset(0)]">
            <PhotoBackdrop src={BACKDROPS.signin} position="40% 60%" phonePosition="30% 60%" scrim="left" fixed eager />

            <div className="relative z-10 mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-6xl flex-col items-center justify-center gap-6 px-4 pb-20 pt-8 lg:flex-row lg:justify-between lg:gap-16 lg:px-8 lg:pb-28 lg:pt-12">

                {/* ── Welcome ───────────────────────────────────────────── */}
                <div className="w-full max-w-md text-center [text-shadow:0_1px_12px_rgb(1_10_4_/_0.6)] lg:max-w-xl lg:text-left">
                    <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-6xl">
                        {t('auth.welcomeBack')}
                    </h1>
                    <p className="mt-2 text-base text-white/85 lg:mt-4 lg:text-lg">
                        {t('auth.signInSubtitle')}
                    </p>

                    {/* Desktop only: on a phone it would push the form below the fold. */}
                    <ul className="mt-8 hidden space-y-3 lg:block">
                        {FEATURES.map(f => (
                            <li key={f.text} className="flex items-center gap-3">
                                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-white/15 bg-farm-night/50">
                                    <f.icon className="h-[18px] w-[18px] text-farm-leaf" aria-hidden="true" />
                                </span>
                                <span className="text-base text-white/90">{f.text}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* ── Sign-in card ─────────────────────────────────────── */}
                <div className={cn('w-full max-w-[420px]', AUTH.card)}>
                    {/* Language first: a farmer who cannot read this page needs to switch before anything else. */}
                    <LanguageQuickBar next="/login" tone="dark" />

                    {/* Two ways in, shown side by side rather than one hidden behind a link. */}
                    <div className={cn(AUTH.tabs, 'mb-5')} role="tablist" aria-label={t('auth.signIn')}>
                        <button type="button" role="tab" suppressHydrationWarning aria-selected={mode === 'password'}
                            onClick={() => setMode('password')} className={AUTH.tab(mode === 'password')}>
                            <KeyRound className="h-4 w-4" aria-hidden="true" />
                            {t('auth.password')}
                        </button>
                        <button type="button" role="tab" suppressHydrationWarning aria-selected={mode === 'otp'}
                            onClick={() => setMode('otp')} className={AUTH.tab(mode === 'otp')}>
                            <Smartphone className="h-4 w-4" aria-hidden="true" />
                            {t('auth.loginWithOtp')}
                        </button>
                    </div>

                    {mode === 'otp' ? (
                        <div className="space-y-4">
                            <div>
                                <Label htmlFor="otp-phone" className={AUTH.label}>{t('auth.phone')}</Label>
                                <PhoneField
                                    id="otp-phone"
                                    value={phone}
                                    onChange={v => { setPhone(v); otpFlow.reset(); setOtp(''); }}
                                    disabled={otpFlow.sent}
                                    invalid={phoneInvalid}
                                    tone="dark"
                                />
                                <FieldError message={phoneInvalid ? t('auth.enterTenDigits') : undefined} />
                            </div>

                            {otpFlow.sent && (
                                <div>
                                    <Label className={AUTH.label}>{t('auth.enterOtp')}</Label>
                                    <OtpInput
                                        value={otp}
                                        onChange={setOtp}
                                        onComplete={submitOtp}
                                        disabled={otpFlow.verifying}
                                        invalid={!!otpFlow.error}
                                        autoFocus
                                        tone="dark"
                                    />
                                    {otpFlow.devOtp && (
                                        <p className="mt-2 text-sm text-amber-300">Dev code: <strong>{otpFlow.devOtp}</strong></p>
                                    )}
                                </div>
                            )}

                            {otpFlow.error && (
                                <p className="flex items-center gap-1.5 text-sm text-red-300" role="alert">
                                    <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                                    {otpFlow.error}
                                </p>
                            )}

                            {!otpFlow.sent ? (
                                <Button
                                    type="button"
                                    onClick={() => otpFlow.send(phone)}
                                    disabled={!isIndianMobile(phone) || otpFlow.sending}
                                    className={AUTH.primary}
                                >
                                    {otpFlow.sending && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                                    {t('auth.sendOtp')}
                                </Button>
                            ) : (
                                <div>
                                    <Button
                                        type="button"
                                        onClick={() => submitOtp(otp)}
                                        disabled={otp.length !== OTP_LENGTH || otpFlow.verifying}
                                        className={AUTH.primary}
                                    >
                                        {otpFlow.verifying && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                                        {t('auth.verify')}
                                    </Button>
                                    <button
                                        type="button"
                                        suppressHydrationWarning
                                        onClick={() => { setOtp(''); otpFlow.send(phone); }}
                                        disabled={otpFlow.secondsLeft > 0 || otpFlow.sending}
                                        className="mt-1 h-11 w-full text-sm font-semibold text-farm-leaf hover:text-farm-sprout disabled:text-white/40"
                                    >
                                        {otpFlow.secondsLeft > 0
                                            ? t('auth.resendIn', { seconds: otpFlow.secondsLeft })
                                            : t('auth.resendOtp')}
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                            <div>
                                <Label htmlFor="email" className={AUTH.label}>{t('auth.email')}</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    inputMode="email"
                                    autoComplete="email"
                                    placeholder="you@example.com"
                                    aria-invalid={!!errors.email}
                                    {...register('email')}
                                    className={cn(AUTH.input, errors.email && AUTH.invalid)}
                                />
                                <FieldError message={errors.email?.message} />
                            </div>

                            <div>
                                {/* "Forgot password?" sits on the label's line, where people look for it, instead of a row of its own. */}
                                <div className="mb-1.5 flex min-h-8 items-center justify-between gap-3">
                                    <Label htmlFor="password" className="text-sm font-medium text-white/85">{t('auth.password')}</Label>
                                    <Link href="/forgot-password" className={cn('py-1 text-sm', AUTH.link)}>
                                        {t('auth.forgotPassword')}
                                    </Link>
                                </div>
                                <div className="relative">
                                    <Input
                                        id="password"
                                        type={showPass ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        placeholder="Your password"
                                        aria-invalid={!!errors.password}
                                        {...register('password')}
                                        className={cn(AUTH.input, 'pr-12', errors.password && AUTH.invalid)}
                                    />
                                    <button
                                        type="button"
                                        suppressHydrationWarning
                                        aria-label={showPass ? 'Hide password' : 'Show password'}
                                        onClick={() => setShowPass(v => !v)}
                                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-white/60 transition-colors hover:text-white"
                                    >
                                        {showPass ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                                    </button>
                                </div>
                                <FieldError message={errors.password?.message} />
                            </div>

                            <Button type="submit" className={AUTH.primary} disabled={isSubmitting}>
                                {isSubmitting
                                    ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t('auth.signingIn')}</>
                                    : t('auth.signIn')}
                            </Button>
                        </form>
                    )}

                    <div className="my-5 flex items-center gap-3">
                        <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                        <span className="text-sm text-white/70">{t('auth.noAccount')}</span>
                        <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                    </div>

                    {/* The two ways to join, side by side even on a phone so they take one row. */}
                    <div className="grid grid-cols-2 gap-2">
                        {([
                            { href: '/register?role=farmer', icon: Sprout,  title: t('auth.rentEquipment'), sub: t('auth.registerFarmer') },
                            { href: '/register?role=owner',  icon: Tractor, title: t('auth.listEquipment'), sub: t('auth.registerOwner') },
                        ]).map(o => (
                            <Link
                                key={o.href}
                                href={o.href}
                                className="flex min-h-14 items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 transition-colors hover:border-farm-leaf/50 hover:bg-white/[0.07]"
                            >
                                {/* No icon on a phone: the two words then fit on one line in each half. */}
                                <span className="hidden h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-farm-leaf/15 sm:flex">
                                    <o.icon className="h-4 w-4 text-farm-leaf" aria-hidden="true" />
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-sm font-semibold leading-tight text-white">{o.title}</span>
                                    <span className="mt-0.5 block text-xs leading-tight text-white/60">{o.sub}</span>
                                </span>
                            </Link>
                        ))}
                    </div>

                    <NeedHelpButton tone="dark" />
                </div>
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={
            <div className="flex min-h-screen items-center justify-center bg-farm-night">
                <Loader2 className="h-8 w-8 animate-spin text-farm-leaf" />
            </div>
        }>
            <LoginForm />
        </Suspense>
    );
}
