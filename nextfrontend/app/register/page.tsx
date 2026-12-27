'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useRef, Suspense } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
    Tractor, Loader2, Eye, EyeOff, CheckCircle2, IndianRupee, MailCheck, Mail, AlertCircle, Smartphone, Sprout,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { nodeApi } from '@/lib/api';
import PincodeField, { PincodeResult } from '@/components/PincodeField';
import { AUTH, LanguageQuickBar, NeedHelpButton } from '@/components/AuthAssist';
import { OtpInput, PhoneField, usePhoneOtp, isIndianMobile, OTP_LENGTH } from '@/components/PhoneOtp';
import PhotoBackdrop from '@/components/PhotoBackdrop';
import { BACKDROPS } from '@/lib/photos';
import { cn } from '@/lib/utils';

type EmailStep = 'idle' | 'sending' | 'awaiting_otp' | 'verifying' | 'verified';

/* ── Password strength ─────────────────────────────────────────────────────── */
type Strength = 0 | 1 | 2 | 3 | 4;

function measureStrength(pw: string): Strength {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 8)           score++;
    if (/[A-Z]/.test(pw))         score++;
    if (/[0-9]/.test(pw))         score++;
    if (/[^A-Za-z0-9]/.test(pw))  score++;
    return score as Strength;
}

const STRENGTH_COLORS: Record<Strength, string> = {
    0: 'bg-white/15', 1: 'bg-red-400', 2: 'bg-amber-400', 3: 'bg-sky-400', 4: 'bg-farm-leaf',
};
const STRENGTH_TEXT: Record<Strength, string> = {
    0: 'text-white/50', 1: 'text-red-300', 2: 'text-amber-300', 3: 'text-sky-300', 4: 'text-farm-leaf',
};

function PasswordStrengthBar({ password }: { password: string }) {
    const { t } = useLanguage();
    const strength = measureStrength(password);
    const STRENGTH_LABELS: Record<Strength, string> = {
        0: '', 1: t('register.strengthWeak'), 2: t('register.strengthFair'),
        3: t('register.strengthStrong'), 4: t('register.strengthVeryStrong'),
    };
    if (!password) return null;
    return (
        <div className="mt-2">
            <div className="mb-1 flex gap-1">
                {[1, 2, 3, 4].map(i => (
                    <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${
                        i <= strength ? STRENGTH_COLORS[strength] : 'bg-white/15'
                    }`} />
                ))}
            </div>
            {STRENGTH_LABELS[strength] && (
                <p className={`text-xs font-semibold ${STRENGTH_TEXT[strength]}`}>
                    {STRENGTH_LABELS[strength]}
                    {strength < 4 && (
                        <span className="ml-1 font-normal text-white/50">
                            — {strength < 2 ? t('register.addUppercaseNumberSymbol') : strength === 2 ? t('register.addNumberSymbol') : t('register.addSpecialChar')}
                        </span>
                    )}
                </p>
            )}
        </div>
    );
}

/* ── Step progress ──────────────────────────────────────────────────────────── */
/**
 * This form is a single page, not a wizard, but it does move through three real
 * phases: prove the email, fill in the details, done. Naming them tells a first-time
 * user how much is left without restructuring a flow that already works.
 */
function StepProgress({ current }: { current: 1 | 2 | 3 }) {
    const { t } = useLanguage();
    const labels = [t('register.stepVerify'), t('register.stepDetails'), t('register.stepDone')];

    return (
        <div className="mb-5">
            <p className="mb-2 text-sm text-white/70">
                {t('register.stepOf', { current, total: 3 })} · <span className="font-medium text-white">{labels[current - 1]}</span>
            </p>
            <div className="flex gap-1.5" aria-hidden="true">
                {[1, 2, 3].map(i => (
                    <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= current ? 'bg-farm-leaf' : 'bg-white/15'}`} />
                ))}
            </div>
        </div>
    );
}

/* ── Schema ─────────────────────────────────────────────────────────────────── */
const passwordSchema = z.string()
    .min(8, 'Min 8 characters')
    .regex(/[A-Z]/, 'One uppercase letter required')
    .regex(/[0-9]/, 'One number required')
    .regex(/[^A-Za-z0-9]/, 'One special character required');

const registerSchema = z.object({
    name:            z.string().min(2, 'Name must be at least 2 characters').max(100).trim(),
    email:           z.string().email('Enter a valid email address'),
    phone:           z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
    pincode:         z.string().length(6).regex(/^\d+$/).optional().or(z.literal('')),
    village:         z.string().max(100).trim().optional(),
    district:        z.string().max(100).trim().optional(),
    state:           z.string().max(100).trim().optional(),
    role:            z.enum(['farmer', 'owner']),
    password:        passwordSchema,
    confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
});

type RegisterForm = z.infer<typeof registerSchema>;

function RegisterInner() {
    const router        = useRouter();
    const searchParams  = useSearchParams();
    const { register: authRegister, loginWithToken } = useAuth();
    const { t } = useLanguage();

    // Only what the product does today: the "500+ machines" and "2,000+ farmers" perks aren't shown
    // until the live listings support them.
    const OWNER_PERKS  = [t('register.ownerPerk1'), t('register.ownerPerk3'), t('register.ownerPerk4')];
    const FARMER_PERKS = [t('register.farmerPerk2'), t('register.farmerPerk3'), t('register.farmerPerk4')];

    const [showPass,        setShowPass]       = useState(false);
    const [showConf,        setShowConf]       = useState(false);
    const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
    const [passwordValue,   setPasswordValue]  = useState('');

    /* Which channel proves this person before the form unlocks. Either works; both reach the same account. */
    const [verifyBy, setVerifyBy] = useState<'email' | 'phone'>('email');
    const [signupToken, setSignupToken] = useState<string | null>(null);
    const [otpValue, setOtpValue] = useState('');
    const phoneOtp = usePhoneOtp('signup');

    /* Email OTP state */
    const [emailStep,     setEmailStep]    = useState<EmailStep>('idle');
    const [emailOtpValue, setEmailOtpValue] = useState('');
    const [emailOtpError, setEmailOtpError] = useState('');

    /* Duplicate availability check */
    const [emailTaken, setEmailTaken] = useState(false);
    const [phoneTaken, setPhoneTaken] = useState(false);
    const emailDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const phoneDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const checkEmailAvailability = async (email: string) => {
        if (!email || !/^[^@]+@[^@]+\.[^@]+$/.test(email)) return;
        try {
            const res = await nodeApi.get<{ emailTaken: boolean }>(`/auth/check-availability?email=${encodeURIComponent(email)}`);
            setEmailTaken(!!res?.emailTaken);
        } catch { /* fail open */ }
    };

    const checkPhoneAvailability = async (phone: string) => {
        if (!phone || phone.length !== 10) return;
        try {
            const res = await nodeApi.get<{ phoneTaken: boolean }>(`/auth/check-availability?phone=${encodeURIComponent(phone)}`);
            setPhoneTaken(!!res?.phoneTaken);
        } catch { /* fail open */ }
    };

    const defaultRole = (searchParams?.get('role') === 'owner' ? 'owner' : 'farmer') as 'farmer' | 'owner';

    const { register, handleSubmit, control, watch, setValue, formState: { errors, isSubmitting } } = useForm<RegisterForm>({
        resolver: zodResolver(registerSchema),
        // phone starts empty (not undefined) so an untouched field reports "Enter a valid 10-digit mobile number".
        defaultValues: { role: defaultRole, phone: '' },
    });

    const role      = watch('role');
    const emailVal  = watch('email');
    const perks     = role === 'owner' ? OWNER_PERKS : FARMER_PERKS;

    /* ── Email OTP handlers ── */
    const handleSendEmailOTP = async () => {
        if (!emailVal) { setEmailOtpError('Enter your email address first'); return; }
        setEmailStep('sending');
        setEmailOtpError('');
        setEmailOtpValue('');
        try {
            const res = await nodeApi.post<{ success: boolean; message?: string; devOtp?: string; devNote?: string }>(
                '/auth/reg-email-send-otp', { email: emailVal }
            );
            setEmailStep('awaiting_otp');
            if (res?.devOtp) {
                setEmailOtpValue(res.devOtp);
                toast.info(`Dev OTP: ${res.devOtp}`, { duration: 15000 });
                if (res.devNote) toast.info(res.devNote, { duration: 10000 });
            } else {
                toast.success(res?.message ?? `OTP sent to ${emailVal}`);
            }
        } catch (err: unknown) {
            setEmailStep('idle');
            setEmailOtpError(err instanceof Error ? err.message : 'Failed to send OTP');
        }
    };

    const handleVerifyEmailOTP = async () => {
        if (emailOtpValue.length !== 6) return;
        setEmailStep('verifying');
        setEmailOtpError('');
        try {
            await nodeApi.post('/auth/reg-email-verify-otp', { email: emailVal, otp: emailOtpValue });
            setEmailStep('verified');
            toast.success('Email verified!');
        } catch (err: unknown) {
            setEmailStep('awaiting_otp');
            setEmailOtpError(err instanceof Error ? err.message : 'Invalid OTP');
        }
    };

    /* ── Pincode auto-fill ── */
    const handlePincodeResolved = (result: PincodeResult) => {
        const opts = { shouldDirty: true, shouldTouch: true } as const;
        setValue('pincode',  result.pincode, opts);
        setValue('village',  result.village ? `${result.village}, ${result.town}` : result.town, opts);
        setValue('district', result.town,    opts);
        setValue('state',    result.state,   opts);
    };

    /* Either channel unlocks the rest of the form. */
    const verified = verifyBy === 'email' ? emailStep === 'verified' : !!signupToken;

    /** Proves the number, then keeps the signup token that step 3 needs. */
    const verifyPhone = async (code: string) => {
        const phone = watch('phone');
        const res = await phoneOtp.verify<{ signupToken: string }>(phone, code);
        if (!res) { setOtpValue(''); return; }
        setSignupToken(res.signupToken);
    };

    /* ── Form submit ── */
    const onSubmit = async (data: RegisterForm) => {
        if (!verified) {
            toast.error(verifyBy === 'email' ? 'Please verify your email first' : 'Please verify your mobile number first');
            return;
        }
        try {
            const { confirmPassword: _, ...payload } = data;

            if (verifyBy === 'phone' && signupToken) {
                // The number is already proved, so it travels in the token rather than the body.
                const res = await nodeApi.post<{ token: string; user: { role: string } }>('/auth/phone/register', {
                    signupToken,
                    name: payload.name,
                    email: payload.email,
                    password: payload.password,
                    role: payload.role,
                    village: payload.village || undefined,
                    district: payload.district || undefined,
                    state: payload.state || undefined,
                });
                loginWithToken(res.token, res.user as never);
                toast.success(t('auth.accountCreated'));
                router.push(payload.role === 'owner' ? '/dashboard/owner' : '/dashboard/farmer');
                return;
            }

            await authRegister({
                ...payload,
                pincode:  payload.pincode  || undefined,
                village:  payload.village  || undefined,
                district: payload.district || undefined,
                state:    payload.state    || undefined,
            });
            setRegisteredEmail(data.email);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : t('register.registrationFailed'));
        }
    };

    const fieldCls = (name: keyof RegisterForm) => cn(AUTH.input, errors[name] && AUTH.invalid);

    /** Small helper so every field reports its error the same way: icon + plain words. */
    const FieldError = ({ name }: { name: keyof RegisterForm }) =>
        errors[name] ? (
            <p className={AUTH.error}>
                <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                {errors[name]?.message as string}
            </p>
        ) : null;

    const VerifiedBadge = ({ label }: { label: string }) => (
        <span className="inline-flex items-center gap-1 rounded-full bg-farm-leaf/15 px-2 py-0.5 text-xs font-semibold text-farm-leaf">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {label}
        </span>
    );

    /* ── Success screen ── */
    if (registeredEmail) {
        return (
            <div className="on-dark relative isolate flex min-h-screen items-center justify-center overflow-x-hidden bg-farm-night px-4 pb-20 pt-24 lg:pb-28 [clip-path:inset(0)]">
                <PhotoBackdrop src={BACKDROPS.getStarted} position="45% 50%" phonePosition="18% 50%" scrim="center" fixed eager />
                <div className={cn('w-full max-w-md text-center', AUTH.card)}>
                    <StepProgress current={3} />
                    <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-farm-leaf/15">
                        <MailCheck className="h-7 w-7 text-farm-leaf" aria-hidden="true" />
                    </span>
                    <h1 className="font-display text-2xl font-bold text-white">{t('auth.accountCreated')}</h1>
                    <p className="mt-2 text-sm leading-relaxed text-white/80">
                        {t('auth.registerSuccess')}{' '}
                        <strong className="break-words text-white">{registeredEmail}</strong>.
                        {' '}{t('auth.verifyPhoneFirst')}.
                    </p>
                    <p className="mt-3 text-sm text-white/70">
                        {t('register.didntReceive')}{' '}
                        <Link href="/verify-email" className={AUTH.link}>{t('register.requestNewLink')}</Link>.
                    </p>
                    <Button className={cn(AUTH.primary, 'mt-6')} onClick={() => router.push('/login')}>
                        {t('auth.goToLogin')}
                    </Button>
                    <NeedHelpButton tone="dark" />
                </div>
            </div>
        );
    }

    const sendingEmail = emailStep === 'sending' || emailStep === 'verifying';

    return (
        /*
         * Why to join on the left (laptops only), and one compact card on the right. Every control is 44px and
         * every field 16px, the same floor as sign in; the card is see-through, frosted only on laptops.
         * The bottom padding leaves room for the footer's photo to dissolve up into this one.
         */
        <div className="on-dark relative isolate min-h-screen overflow-x-clip bg-farm-night pt-16 [clip-path:inset(0)]">
            <PhotoBackdrop src={BACKDROPS.getStarted} position="45% 50%" phonePosition="18% 50%" scrim="left" fixed eager />

            <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center gap-8 px-4 pb-20 pt-6 sm:pt-8 lg:flex-row lg:items-start lg:justify-between lg:gap-16 lg:px-8 lg:pb-28 lg:pt-12">

                {/* ── Why join (laptops) ───────────────────────────────── */}
                <aside className="hidden max-w-md [text-shadow:0_1px_12px_rgb(1_10_4_/_0.6)] lg:sticky lg:top-28 lg:block lg:pt-10">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-farm-night/50">
                        {role === 'owner'
                            ? <IndianRupee className="h-6 w-6 text-farm-leaf" aria-hidden="true" />
                            : <Sprout className="h-6 w-6 text-farm-leaf" aria-hidden="true" />}
                    </span>
                    <h2 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight text-white xl:text-5xl">
                        {role === 'owner' ? t('register.ownerHeading') : t('register.farmerHeading')}
                    </h2>
                    <ul className="mt-6 space-y-3">
                        {perks.map(p => (
                            <li key={p} className="flex items-center gap-3">
                                <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-farm-leaf" aria-hidden="true" />
                                <span className="text-base text-white/90">{p}</span>
                            </li>
                        ))}
                    </ul>
                </aside>

                {/* ── The form ─────────────────────────────────────────── */}
                <div className={cn('w-full max-w-[480px]', AUTH.card)}>
                    <LanguageQuickBar next="/register" tone="dark" />

                    <h1 className="font-display text-2xl font-bold text-white">{t('auth.createAccount')}</h1>
                    <p className="mb-4 mt-1 text-sm text-white/70">{t('auth.createAccountSubtitle')}</p>

                    <StepProgress current={verified ? 2 : 1} />

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

                        {/* Role: two compact options side by side, even on a phone */}
                        <div>
                            <Label className={AUTH.label}>{t('auth.iWantTo')}</Label>
                            <Controller
                                name="role"
                                control={control}
                                render={({ field }) => (
                                    <RadioGroup value={field.value} onValueChange={field.onChange} className="grid grid-cols-2 gap-2">
                                        {(['farmer', 'owner'] as const).map(r => {
                                            const on = field.value === r;
                                            const Icon = r === 'farmer' ? Sprout : Tractor;
                                            return (
                                                <label
                                                    key={r}
                                                    htmlFor={`role-${r}`}
                                                    className={cn(
                                                        'flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors',
                                                        on ? 'border-farm-leaf bg-farm-leaf/10' : 'border-white/10 bg-white/[0.04] hover:border-white/25',
                                                    )}
                                                >
                                                    <RadioGroupItem value={r} id={`role-${r}`} className="sr-only" />
                                                    {/* Icon above the title, so the title has the card's full width on a phone. */}
                                                    <Icon className={cn('mb-1 h-5 w-5', on ? 'text-farm-leaf' : 'text-white/60')} aria-hidden="true" />
                                                    <span className="text-sm font-semibold leading-tight text-white">
                                                        {r === 'farmer' ? t('auth.rentEquipment') : t('auth.listEquipment')}
                                                    </span>
                                                    <span className="text-xs leading-snug text-white/65">
                                                        {r === 'farmer' ? t('auth.rentMachinesDesc') : t('auth.ownMachinesDesc')}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </RadioGroup>
                                )}
                            />
                        </div>

                        {/* ── Prove who you are: email or mobile, whichever the person can use ── */}
                        <div className="space-y-4">
                            <div className={AUTH.tabs} role="tablist" aria-label={t('auth.iWantTo')}>
                                <button type="button" role="tab" suppressHydrationWarning aria-selected={verifyBy === 'email'}
                                    onClick={() => setVerifyBy('email')} className={AUTH.tab(verifyBy === 'email')}>
                                    <Mail className="h-4 w-4" aria-hidden="true" />
                                    {t('auth.verifyByEmail')}
                                </button>
                                <button type="button" role="tab" suppressHydrationWarning aria-selected={verifyBy === 'phone'}
                                    onClick={() => setVerifyBy('phone')} className={AUTH.tab(verifyBy === 'phone')}>
                                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                                    {t('auth.verifyByPhone')}
                                </button>
                            </div>

                            {verifyBy === 'phone' && (
                                <div className="space-y-3">
                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between gap-2">
                                            <Label htmlFor="signup-phone" className="text-sm font-medium text-white/85">{t('auth.phone')}</Label>
                                            {signupToken && <VerifiedBadge label={t('auth.phoneVerifiedBadge')} />}
                                        </div>
                                        <div className="flex gap-2">
                                            <div className="min-w-0 flex-1">
                                                <PhoneField
                                                    id="signup-phone"
                                                    value={watch('phone') ?? ''}
                                                    onChange={v => {
                                                        setValue('phone', v, { shouldDirty: true });
                                                        setSignupToken(null);
                                                        setOtpValue('');
                                                        phoneOtp.reset();
                                                    }}
                                                    disabled={!!signupToken || phoneOtp.sent}
                                                    invalid={!!watch('phone') && !isIndianMobile(watch('phone'))}
                                                    tone="dark"
                                                />
                                            </div>
                                            {!signupToken && !phoneOtp.sent && (
                                                <Button
                                                    type="button"
                                                    onClick={() => phoneOtp.send(watch('phone'))}
                                                    disabled={!isIndianMobile(watch('phone') ?? '') || phoneOtp.sending}
                                                    className={AUTH.action}
                                                >
                                                    {phoneOtp.sending ? <Loader2 className="h-5 w-5 animate-spin" /> : t('auth.sendOtp')}
                                                </Button>
                                            )}
                                        </div>
                                    </div>

                                    {!signupToken && phoneOtp.sent && (
                                        <div>
                                            <Label className={AUTH.label}>{t('auth.enterOtp')}</Label>
                                            <OtpInput
                                                value={otpValue}
                                                onChange={setOtpValue}
                                                onComplete={verifyPhone}
                                                disabled={phoneOtp.verifying}
                                                invalid={!!phoneOtp.error}
                                                autoFocus
                                                tone="dark"
                                            />
                                            {phoneOtp.devOtp && (
                                                <p className="mt-2 text-sm text-amber-300">Dev code: <strong>{phoneOtp.devOtp}</strong></p>
                                            )}
                                            <div className="mt-3 flex gap-2">
                                                <Button
                                                    type="button"
                                                    onClick={() => verifyPhone(otpValue)}
                                                    disabled={otpValue.length !== OTP_LENGTH || phoneOtp.verifying}
                                                    className={cn(AUTH.action, 'flex-1')}
                                                >
                                                    {phoneOtp.verifying && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                                                    {t('auth.verify')}
                                                </Button>
                                                <button
                                                    type="button"
                                                    suppressHydrationWarning
                                                    onClick={() => { setOtpValue(''); phoneOtp.send(watch('phone')); }}
                                                    disabled={phoneOtp.secondsLeft > 0 || phoneOtp.sending}
                                                    className="h-11 px-3 text-sm font-semibold text-farm-leaf hover:text-farm-sprout disabled:text-white/40"
                                                >
                                                    {phoneOtp.secondsLeft > 0
                                                        ? t('auth.resendIn', { seconds: phoneOtp.secondsLeft })
                                                        : t('auth.resendOtp')}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {phoneOtp.error && (
                                        <p className="flex items-center gap-1.5 text-sm text-red-300" role="alert">
                                            <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                                            {phoneOtp.error}
                                        </p>
                                    )}
                                </div>
                            )}

                            {verifyBy === 'email' && (
                                <div className="space-y-3">
                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between gap-2">
                                            <Label htmlFor="email" className="text-sm font-medium text-white/85">{t('auth.email')}</Label>
                                            {emailStep === 'verified' && <VerifiedBadge label="Verified" />}
                                        </div>

                                        {emailStep === 'verified' ? (
                                            <div className="flex h-11 items-center gap-2 rounded-lg border border-farm-leaf/50 bg-farm-leaf/10 px-3.5">
                                                <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-farm-leaf" aria-hidden="true" />
                                                {/* min-w-0 + truncate, or a long address pushes "Change" off a 360px screen */}
                                                <span className="min-w-0 truncate text-base text-white">{emailVal}</span>
                                                <button
                                                    type="button"
                                                    suppressHydrationWarning
                                                    onClick={() => { setEmailStep('idle'); setEmailOtpValue(''); setValue('email', '', { shouldDirty: true }); }}
                                                    className="ml-auto flex-shrink-0 text-sm font-semibold text-farm-leaf hover:text-farm-sprout hover:underline"
                                                >
                                                    Change
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex gap-2">
                                                <Input
                                                    id="email"
                                                    type="email"
                                                    placeholder="raju@example.com"
                                                    {...register('email')}
                                                    onChange={e => { register('email').onChange(e); if (emailStep !== 'idle') { setEmailStep('idle'); setEmailOtpValue(''); } setEmailOtpError(''); setEmailTaken(false); }}
                                                    onBlur={e => { register('email').onBlur(e); const v = e.target.value; if (emailDebounceRef.current) clearTimeout(emailDebounceRef.current); emailDebounceRef.current = setTimeout(() => checkEmailAvailability(v), 300); }}
                                                    disabled={sendingEmail}
                                                    inputMode="email"
                                                    autoComplete="email"
                                                    className={cn(AUTH.input, 'min-w-0 flex-1', errors.email && AUTH.invalid)}
                                                />
                                                <Button
                                                    type="button"
                                                    onClick={handleSendEmailOTP}
                                                    disabled={sendingEmail || emailTaken}
                                                    className={AUTH.action}
                                                >
                                                    {emailStep === 'sending'
                                                        ? <Loader2 className="h-5 w-5 animate-spin" />
                                                        : emailStep === 'awaiting_otp' ? 'Resend OTP' : 'Send OTP'}
                                                </Button>
                                            </div>
                                        )}
                                        <FieldError name="email" />
                                        {emailTaken && !errors.email && (
                                            <p className="mt-1.5 text-sm text-amber-300">
                                                This email is already registered.{' '}
                                                <Link href="/login" className={AUTH.link}>Sign in instead</Link>
                                            </p>
                                        )}
                                    </div>

                                    {(emailStep === 'awaiting_otp' || emailStep === 'verifying') && (
                                        <div>
                                            <p className="mb-1.5 text-sm text-white/75">
                                                OTP sent to <strong className="break-words font-semibold text-white">{emailVal}</strong> — check your inbox
                                            </p>
                                            <div className="flex gap-2">
                                                <Input
                                                    type="text"
                                                    inputMode="numeric"
                                                    autoComplete="one-time-code"
                                                    placeholder="6-digit code"
                                                    aria-label="Email verification code"
                                                    value={emailOtpValue}
                                                    onChange={e => { setEmailOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6)); setEmailOtpError(''); }}
                                                    maxLength={6}
                                                    className={cn(AUTH.input, 'min-w-0 flex-1 font-mono tracking-[0.3em]')}
                                                    autoFocus
                                                />
                                                <Button
                                                    type="button"
                                                    onClick={handleVerifyEmailOTP}
                                                    disabled={emailOtpValue.length !== 6 || emailStep === 'verifying'}
                                                    className={AUTH.action}
                                                >
                                                    {emailStep === 'verifying' ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Verify'}
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                    {emailOtpError && <p className="text-sm text-red-300" role="alert">{emailOtpError}</p>}
                                </div>
                            )}
                        </div>

                        {/* ── The rest unlocks once the person is proved, by either channel ── */}
                        <div className={cn('space-y-4 transition-opacity', !verified && 'pointer-events-none select-none opacity-40')}>
                            <div>
                                <Label htmlFor="name" className={AUTH.label}>{t('auth.name')} *</Label>
                                <Input id="name" placeholder="Raju Reddy" autoComplete="name" {...register('name')} className={fieldCls('name')} />
                                <FieldError name="name" />
                            </div>

                            {/* Proved by mobile already? Then the number was entered above and isn't asked again. */}
                            {verifyBy === 'email' && (
                                <div>
                                    <Label htmlFor="phone" className={AUTH.label}>{t('auth.phone')} *</Label>
                                    <PhoneField
                                        id="phone"
                                        value={watch('phone') ?? ''}
                                        onChange={v => { setValue('phone', v, { shouldDirty: true, shouldValidate: !!errors.phone }); setPhoneTaken(false); }}
                                        onBlur={v => { if (phoneDebounceRef.current) clearTimeout(phoneDebounceRef.current); phoneDebounceRef.current = setTimeout(() => checkPhoneAvailability(v), 300); }}
                                        invalid={!!errors.phone}
                                        tone="dark"
                                    />
                                    <FieldError name="phone" />
                                    {phoneTaken && !errors.phone && (
                                        <p className="mt-1.5 text-sm text-amber-300">
                                            This phone number is already linked to an account.{' '}
                                            <Link href="/login" className={AUTH.link}>Sign in</Link>
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Short fields two to a row, even on a phone: the PIN code fills in the other three. */}
                            <div className="grid grid-cols-2 gap-3">
                                <PincodeField onResolved={handlePincodeResolved} tone="dark" />
                                <div>
                                    <Label htmlFor="village" className={AUTH.label}>{t('auth.village')}</Label>
                                    <Input id="village" placeholder={t('register.autoFilled')} {...register('village')} className={fieldCls('village')} />
                                </div>
                                <div>
                                    <Label htmlFor="district" className={AUTH.label}>{t('auth.district')}</Label>
                                    <Input id="district" placeholder={t('register.autoFilled')} {...register('district')} className={fieldCls('district')} />
                                </div>
                                <div>
                                    <Label htmlFor="state" className={AUTH.label}>{t('auth.state')}</Label>
                                    <Input id="state" placeholder={t('register.autoFilled')} {...register('state')} className={fieldCls('state')} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
                                <div>
                                    <Label htmlFor="password" className={AUTH.label}>{t('auth.passwordLabel')} *</Label>
                                    <div className="relative">
                                        <Input id="password" type={showPass ? 'text' : 'password'} autoComplete="new-password" placeholder={t('register.passwordPlaceholder')}
                                            {...register('password', { onChange: e => setPasswordValue(e.target.value) })}
                                            className={cn(fieldCls('password'), 'pr-12')} />
                                        <button type="button" suppressHydrationWarning aria-label={showPass ? 'Hide password' : 'Show password'} onClick={() => setShowPass(v => !v)}
                                            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-white/60 transition-colors hover:text-white">
                                            {showPass ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                                        </button>
                                    </div>
                                    <PasswordStrengthBar password={passwordValue} />
                                    <FieldError name="password" />
                                </div>

                                <div>
                                    <Label htmlFor="confirmPassword" className={AUTH.label}>{t('auth.confirmPassword')} *</Label>
                                    <div className="relative">
                                        <Input id="confirmPassword" type={showConf ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter password"
                                            {...register('confirmPassword')} className={cn(fieldCls('confirmPassword'), 'pr-12')} />
                                        <button type="button" suppressHydrationWarning aria-label={showConf ? 'Hide password' : 'Show password'} onClick={() => setShowConf(v => !v)}
                                            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-white/60 transition-colors hover:text-white">
                                            {showConf ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                                        </button>
                                    </div>
                                    <FieldError name="confirmPassword" />
                                </div>
                            </div>
                        </div>

                        <Button type="submit" className={AUTH.primary} disabled={isSubmitting || !verified}>
                            {isSubmitting
                                ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t('auth.creatingAccount')}</>
                                : !verified
                                ? (verifyBy === 'email' ? 'Verify email to continue' : 'Verify your number to continue')
                                : t(role === 'owner' ? 'auth.createOwnerAccount' : 'auth.createFarmerAccount')}
                        </Button>
                    </form>

                    <p className="mt-4 text-center text-sm text-white/75">
                        {t('auth.alreadyHaveAccount')}{' '}
                        <Link href="/login" className={AUTH.link}>{t('auth.signIn')}</Link>
                    </p>

                    <NeedHelpButton tone="dark" />

                    <p className="mt-4 text-center text-xs leading-relaxed text-white/55">
                        {t('register.termsAgreement')}{' '}
                        <Link href="/" className="underline underline-offset-2 hover:text-white">{t('register.termsOfService')}</Link>
                        {' '}{t('register.and')}{' '}
                        <Link href="/" className="underline underline-offset-2 hover:text-white">{t('register.privacyPolicy')}</Link>.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default function RegisterPage() {
    return (
        <Suspense>
            <RegisterInner />
        </Suspense>
    );
}
