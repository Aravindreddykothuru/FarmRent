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
    Tractor, Loader2, Eye, EyeOff, CheckCircle2, IndianRupee, MailCheck, Mail, AlertCircle, Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { nodeApi } from '@/lib/api';
import PincodeField, { PincodeResult } from '@/components/PincodeField';
import { LanguageQuickBar, NeedHelpButton } from '@/components/AuthAssist';
import { OtpInput, PhoneField, usePhoneOtp, isIndianMobile, OTP_LENGTH } from '@/components/PhoneOtp';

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
    0: 'bg-ink/10', 1: 'bg-[#b4533a]', 2: 'bg-[#b7791f]', 3: 'bg-[#5f8a3a]', 4: 'bg-field',
};
const STRENGTH_TEXT: Record<Strength, string> = {
    0: 'text-ink-3', 1: 'text-[#9b3b2a]', 2: 'text-[#8a5a12]', 3: 'text-[#4b6e2e]', 4: 'text-field',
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
        <div className="mt-1.5">
            <div className="flex gap-1 mb-1">
                {[1, 2, 3, 4].map(i => (
                    <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                        i <= strength ? STRENGTH_COLORS[strength] : 'bg-ink/10'
                    }`} />
                ))}
            </div>
            {STRENGTH_LABELS[strength] && (
                <p className={`text-sm font-medium ${STRENGTH_TEXT[strength]}`}>
                    {STRENGTH_LABELS[strength]}
                    {strength < 4 && (
                        <span className="ml-1 font-normal text-ink-3">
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
        <div className="mb-6">
            <p className="mb-2 text-base font-medium text-ink">
                {t('register.stepOf', { current, total: 3 })} — {labels[current - 1]}
            </p>
            <div className="flex gap-2" aria-hidden="true">
                {[1, 2, 3].map(i => (
                    <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                            i <= current ? 'bg-field' : 'bg-ink/10'
                        }`}
                    />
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

    const OWNER_PERKS  = [t('register.ownerPerk1'), t('register.ownerPerk2'), t('register.ownerPerk3'), t('register.ownerPerk4')];
    const FARMER_PERKS = [t('register.farmerPerk1'), t('register.farmerPerk2'), t('register.farmerPerk3'), t('register.farmerPerk4')];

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
        defaultValues: { role: defaultRole },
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

    const fieldCls = (name: keyof RegisterForm) =>
        `h-12 rounded-[10px] border-ink/15 bg-paper-card text-base text-ink placeholder:text-ink-3 focus-visible:ring-field ${errors[name] ? 'border-[#b4533a]' : ''}`;

    // Same 48px / 16px floor as the login screen.
    const tabCls = (active: boolean) =>
        `flex h-12 items-center justify-center gap-2 rounded-[10px] border text-base font-medium transition-colors duration-150 ${
            active
                ? 'border-field bg-field-soft text-field ring-1 ring-field'
                : 'border-ink/15 bg-paper-card text-ink-2 hover:border-ink/30 hover:text-ink'
        }`;
    const labelCls = 'mb-1.5 block text-base font-medium text-ink';
    const smallBtn = 'h-12 rounded-[10px] px-5 text-base font-medium';

    /** Small helper so every field reports its error the same way: icon + plain words. */
    const FieldError = ({ name }: { name: keyof RegisterForm }) =>
        errors[name] ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#9b3b2a]">
                <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {errors[name]?.message as string}
            </p>
        ) : null;

    /* ── Success screen ── */
    if (registeredEmail) {
        return (
            <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-paper px-4 py-10">
                <div className="w-full max-w-md rounded-2xl border border-ink/10 bg-paper-card p-6 text-center shadow-[0_24px_48px_-32px_rgba(31,27,22,0.3)] sm:p-8">
                    <StepProgress current={3} />
                    <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-field-soft">
                        <MailCheck className="h-6 w-6 text-field" strokeWidth={1.5} />
                    </span>
                    <h1 className="mb-2 text-2xl font-medium text-ink">{t('auth.accountCreated')}</h1>
                    <p className="mb-6 text-base text-ink-2">
                        {t('auth.registerSuccess')}{' '}
                        <span className="break-words font-medium text-ink">{registeredEmail}</span>.
                        {' '}{t('auth.verifyPhoneFirst')}.
                    </p>
                    <p className="mb-6 text-sm text-ink-2">
                        {t('register.didntReceive')}{' '}
                        <Link href="/verify-email" className="text-field hover:text-field-hover hover:underline">
                            {t('register.requestNewLink')}
                        </Link>.
                    </p>
                    <Button
                        className="h-14 w-full rounded-[10px] text-lg font-medium"
                        onClick={() => router.push('/login')}
                    >
                        {t('auth.goToLogin')}
                    </Button>
                    <NeedHelpButton />
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-paper text-ink lg:flex">

            {/* ── Left panel ──────────────────────────────────────────── */}
            <div className="hidden border-r border-ink/[0.08] bg-paper-raised/60 lg:flex lg:w-[40%] lg:flex-col lg:justify-center lg:py-16 lg:pl-[max(3rem,calc((100vw-1280px)/2+2rem))] lg:pr-12 xl:pr-16">
                <div className="max-w-md">
                    <p className="text-sm text-ink-3">{role === 'owner' ? t('home.forOwners') : t('home.forFarmers')}</p>
                    <h2 className="mt-3 text-[40px] font-medium leading-[1.05] tracking-[-0.02em] text-ink">
                        {role === 'owner' ? t('register.ownerHeading') : t('register.farmerHeading')}
                    </h2>
                    <p className="mt-4 text-base leading-relaxed text-ink-2">
                        {role === 'owner' ? t('register.ownerDesc') : t('register.farmerDesc')}
                    </p>
                    <ul className="mt-8 space-y-3">
                        {perks.map(p => (
                            <li key={p} className="flex items-center gap-3 text-base text-ink-2">
                                <CheckCircle2 className="h-[18px] w-[18px] flex-shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                                {p}
                            </li>
                        ))}
                    </ul>
                    <p className="mt-10 text-base text-ink-2">
                        {t('register.alreadyHaveAccount')}{' '}
                        <Link href="/login" className="text-field hover:text-field-hover hover:underline">{t('auth.signIn')}</Link>
                    </p>
                </div>
            </div>

            {/* ── Right panel (form) ─────────────────────────────────── */}
            <div className="flex-1">
                <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
                    <div className="w-full max-w-lg rounded-2xl border border-ink/10 bg-paper-card p-5 shadow-[0_24px_48px_-32px_rgba(31,27,22,0.3)] sm:p-8">

                        <LanguageQuickBar next="/register" />

                        <div className="mb-6">
                            <h1 className="text-3xl font-medium leading-tight text-ink">{t('auth.createAccount')}</h1>
                            <p className="mt-2 text-base text-ink-2">{t('auth.createAccountSubtitle')}</p>
                        </div>

                        <StepProgress current={verified ? 2 : 1} />

                        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

                            {/* Role selector */}
                            <div>
                                <Label className="mb-2 block text-base font-medium text-ink">{t('auth.iWantTo')}</Label>
                                <Controller
                                    name="role"
                                    control={control}
                                    render={({ field }) => (
                                        <RadioGroup value={field.value} onValueChange={field.onChange} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {(['farmer', 'owner'] as const).map(r => (
                                                <label
                                                    key={r}
                                                    htmlFor={`role-${r}`}
                                                    className={`flex min-h-[72px] cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors duration-150 ${
                                                        field.value === r
                                                            ? 'border-field bg-field-soft ring-1 ring-field'
                                                            : 'border-ink/15 bg-paper-card hover:border-ink/30 hover:bg-paper-raised'
                                                    }`}
                                                >
                                                    <RadioGroupItem value={r} id={`role-${r}`} className="sr-only" />
                                                    {r === 'farmer'
                                                        ? <Tractor className="h-5 w-5 flex-shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                                                        : <IndianRupee className="h-5 w-5 flex-shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />}
                                                    <div>
                                                        <p className="text-base font-medium text-ink">
                                                            {r === 'farmer' ? t('auth.rentEquipment') : t('auth.listEquipment')}
                                                        </p>
                                                        <p className="text-base text-ink-2">
                                                            {r === 'farmer' ? t('auth.rentMachinesDesc') : t('auth.ownMachinesDesc')}
                                                        </p>
                                                    </div>
                                                </label>
                                            ))}
                                        </RadioGroup>
                                    )}
                                />
                            </div>

                            {/* ── Prove who you are: email or mobile, whichever the person can use ── */}
                            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label={t('auth.iWantTo')}>
                                <button
                                    type="button" role="tab" suppressHydrationWarning
                                    aria-selected={verifyBy === 'email'}
                                    onClick={() => setVerifyBy('email')}
                                    className={tabCls(verifyBy === 'email')}
                                >
                                    <Mail className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                                    {t('auth.verifyByEmail')}
                                </button>
                                <button
                                    type="button" role="tab" suppressHydrationWarning
                                    aria-selected={verifyBy === 'phone'}
                                    onClick={() => setVerifyBy('phone')}
                                    className={tabCls(verifyBy === 'phone')}
                                >
                                    <Smartphone className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                                    {t('auth.verifyByPhone')}
                                </button>
                            </div>

                            {verifyBy === 'phone' && (
                                <div className="space-y-3 rounded-xl border border-ink/10 bg-paper p-4">
                                    <div className="flex items-center gap-2">
                                        <Smartphone className="h-5 w-5 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                                        <span className="text-base font-medium text-ink">{t('auth.verifyByPhone')}</span>
                                        {signupToken && (
                                            <span className="ml-auto flex items-center gap-1.5 text-sm text-field">
                                                <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} /> {t('auth.phoneVerifiedBadge')}
                                            </span>
                                        )}
                                    </div>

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
                                    />

                                    {!signupToken && phoneOtp.sent && (
                                        <div className="space-y-2">
                                            <OtpInput
                                                value={otpValue}
                                                onChange={setOtpValue}
                                                onComplete={verifyPhone}
                                                disabled={phoneOtp.verifying}
                                                invalid={!!phoneOtp.error}
                                                autoFocus
                                            />
                                            {phoneOtp.devOtp && (
                                                <p className="text-sm text-earth">Dev code: <span className="font-mono">{phoneOtp.devOtp}</span></p>
                                            )}
                                        </div>
                                    )}

                                    {phoneOtp.error && (
                                        <p className="flex items-center gap-1.5 text-sm text-[#9b3b2a]" role="alert">
                                            <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                                            {phoneOtp.error}
                                        </p>
                                    )}

                                    {!signupToken && (
                                        <div className="flex flex-wrap gap-2">
                                            {!phoneOtp.sent ? (
                                                <Button
                                                    type="button"
                                                    onClick={() => phoneOtp.send(watch('phone'))}
                                                    disabled={!isIndianMobile(watch('phone') ?? '') || phoneOtp.sending}
                                                    className={smallBtn}
                                                >
                                                    {phoneOtp.sending && <Loader2 className="h-5 w-5 animate-spin mr-2" />}
                                                    {t('auth.sendOtp')}
                                                </Button>
                                            ) : (
                                                <>
                                                    <Button
                                                        type="button"
                                                        onClick={() => verifyPhone(otpValue)}
                                                        disabled={otpValue.length !== OTP_LENGTH || phoneOtp.verifying}
                                                        className={smallBtn}
                                                    >
                                                        {phoneOtp.verifying && <Loader2 className="h-5 w-5 animate-spin mr-2" />}
                                                        {t('auth.verify')}
                                                    </Button>
                                                    <button
                                                        type="button"
                                                        suppressHydrationWarning
                                                        onClick={() => { setOtpValue(''); phoneOtp.send(watch('phone')); }}
                                                        disabled={phoneOtp.secondsLeft > 0 || phoneOtp.sending}
                                                        className="h-12 px-3 text-base text-field hover:text-field-hover hover:underline disabled:text-ink-3 disabled:no-underline"
                                                    >
                                                        {phoneOtp.secondsLeft > 0
                                                            ? t('auth.resendIn', { seconds: phoneOtp.secondsLeft })
                                                            : t('auth.resendOtp')}
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ── Email OTP verification ── */}
                            {verifyBy === 'email' && (
                            <div className="space-y-3 rounded-xl border border-ink/10 bg-paper p-4">
                                <div className="flex items-center gap-2">
                                    <Mail className="h-5 w-5 text-ink-3" strokeWidth={1.5} />
                                    <span className="text-base font-medium text-ink">Verify your email</span>
                                    {emailStep === 'verified' && (
                                        <span className="ml-auto flex items-center gap-1.5 text-sm text-field">
                                            <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} /> Verified
                                        </span>
                                    )}
                                </div>

                                {emailStep === 'verified' ? (
                                    <div className="flex min-h-[48px] items-center gap-2 rounded-[10px] border border-field/40 bg-field-soft px-3">
                                        <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-field" strokeWidth={1.5} />
                                        {/* min-w-0 + truncate, or a long address pushes "Change" off a 360px screen */}
                                        <span className="min-w-0 truncate text-base text-ink">{emailVal}</span>
                                        <button
                                            type="button"
                                            suppressHydrationWarning
                                            onClick={() => { setEmailStep('idle'); setEmailOtpValue(''); setValue('email', '', { shouldDirty: true }); }}
                                            className="ml-auto flex h-11 flex-shrink-0 items-center text-base text-field underline underline-offset-4 hover:text-field-hover"
                                        >
                                            Change
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex gap-2">
                                            <Input
                                                id="email"
                                                type="email"
                                                placeholder="raju@example.com"
                                                {...register('email')}
                                                onChange={e => { register('email').onChange(e); if (emailStep !== 'idle') { setEmailStep('idle'); setEmailOtpValue(''); } setEmailOtpError(''); setEmailTaken(false); }}
                                                onBlur={e => { register('email').onBlur(e); const v = e.target.value; if (emailDebounceRef.current) clearTimeout(emailDebounceRef.current); emailDebounceRef.current = setTimeout(() => checkEmailAvailability(v), 300); }}
                                                disabled={emailStep === 'sending' || emailStep === 'verifying'}
                                                inputMode="email"
                                                autoComplete="email"
                                                className={`h-12 min-w-0 flex-1 rounded-[10px] border-ink/15 bg-paper-card text-base text-ink placeholder:text-ink-3 focus-visible:ring-field ${errors.email ? 'border-[#b4533a]' : ''}`}
                                            />
                                            <Button
                                                type="button"
                                                onClick={handleSendEmailOTP}
                                                disabled={emailStep === 'sending' || emailStep === 'verifying' || emailTaken}
                                                className={`${smallBtn} whitespace-nowrap px-4`}
                                            >
                                                {emailStep === 'sending'
                                                    ? <Loader2 className="h-5 w-5 animate-spin" />
                                                    : emailStep === 'awaiting_otp' ? 'Resend OTP' : 'Send OTP'}
                                            </Button>
                                        </div>
                                        <FieldError name="email" />
                                        {emailTaken && !errors.email && (
                                            <p className="-mt-1 text-sm text-earth">
                                                This email is already registered.{' '}
                                                <Link href="/login" className="text-field underline underline-offset-4">Sign in instead</Link>
                                            </p>
                                        )}

                                        {(emailStep === 'awaiting_otp' || emailStep === 'verifying') && (
                                            <div className="space-y-1.5 pt-1">
                                                <p className="text-base text-ink-2">OTP sent to <span className="break-words text-ink">{emailVal}</span>. Check your inbox.</p>
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        inputMode="numeric"
                                                        autoComplete="one-time-code"
                                                        placeholder="6-digit OTP"
                                                        value={emailOtpValue}
                                                        onChange={e => { setEmailOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6)); setEmailOtpError(''); }}
                                                        maxLength={6}
                                                        className="h-12 min-w-0 flex-1 rounded-[10px] border border-ink/15 bg-paper-card px-3 font-mono text-base tracking-widest text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-ink-3 focus:border-field focus:outline-none focus:ring-2 focus:ring-field/30"
                                                        autoFocus
                                                    />
                                                    <Button
                                                        type="button"
                                                        onClick={handleVerifyEmailOTP}
                                                        disabled={emailOtpValue.length !== 6 || emailStep === 'verifying'}
                                                        className={smallBtn}
                                                    >
                                                        {emailStep === 'verifying' ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Verify'}
                                                    </Button>
                                                </div>
                                            </div>
                                        )}
                                        {emailOtpError && <p className="text-sm text-[#9b3b2a]">{emailOtpError}</p>}
                                    </>
                                )}
                            </div>
                            )}

                            {/* ── Rest of form (locked until the person is proved, by either channel) ── */}
                            <div className={`space-y-3 transition-opacity duration-300 ${!verified ? 'opacity-40 pointer-events-none select-none' : ''}`}>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="sm:col-span-2">
                                        <Label htmlFor="name" className={labelCls}>{t('auth.name')} *</Label>
                                        <Input id="name" placeholder="Raju Reddy" {...register('name')} className={fieldCls('name')} />
                                        <FieldError name="name" />
                                    </div>

                                    <div className="sm:col-span-2">
                                        <Label htmlFor="phone" className={labelCls}>{t('auth.phone')} *</Label>
                                        <div className={`flex items-center overflow-hidden rounded-[10px] border bg-paper-card ${errors.phone ? 'border-[#b4533a]' : 'border-ink/15'} focus-within:border-field focus-within:ring-2 focus-within:ring-field/30`}>
                                            <span className="flex h-12 select-none items-center border-r border-ink/10 bg-paper-raised px-3 font-mono text-base text-ink-2">+91</span>
                                            <input
                                                type="tel"
                                                inputMode="numeric"
                                                placeholder="9876543210"
                                                maxLength={10}
                                                {...register('phone')}
                                                onChange={e => { setValue('phone', e.target.value.replace(/\D/g, '').slice(0, 10), { shouldDirty: true }); setPhoneTaken(false); }}
                                                onBlur={e => { const v = e.target.value.replace(/\D/g, ''); if (phoneDebounceRef.current) clearTimeout(phoneDebounceRef.current); phoneDebounceRef.current = setTimeout(() => checkPhoneAvailability(v), 300); }}
                                                className="h-12 min-w-0 flex-1 bg-transparent px-3 text-base text-ink outline-none placeholder:text-ink-3"
                                            />
                                        </div>
                                        <FieldError name="phone" />
                                        {phoneTaken && !errors.phone && (
                                            <p className="mt-1.5 text-sm text-earth">
                                                This phone number is already linked to an account.{' '}
                                                <Link href="/login" className="text-field underline underline-offset-4">Sign in</Link>
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <PincodeField onResolved={handlePincodeResolved} />
                                    </div>
                                    <div>
                                        <Label htmlFor="village" className={labelCls}>{t('auth.village')}</Label>
                                        <Input id="village" placeholder={t('register.autoFilled')} {...register('village')} className={fieldCls('village')} />
                                    </div>
                                    <div>
                                        <Label htmlFor="district" className={labelCls}>{t('auth.district')}</Label>
                                        <Input id="district" placeholder={t('register.autoFilled')} {...register('district')} className={fieldCls('district')} />
                                    </div>
                                    <div>
                                        <Label htmlFor="state" className={labelCls}>{t('auth.state')}</Label>
                                        <Input id="state" placeholder={t('register.autoFilled')} {...register('state')} className={fieldCls('state')} />
                                    </div>

                                    <div>
                                        <Label htmlFor="password" className={labelCls}>{t('auth.passwordLabel')} *</Label>
                                        <div className="relative">
                                            <Input id="password" type={showPass ? 'text' : 'password'} placeholder={t('register.passwordPlaceholder')}
                                                {...register('password', { onChange: e => setPasswordValue(e.target.value) })}
                                                className={`${fieldCls('password')} pr-14`} />
                                            <button type="button" suppressHydrationWarning aria-label={showPass ? 'Hide password' : 'Show password'} onClick={() => setShowPass(v => !v)}
                                                className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-ink-3 transition-colors duration-150 hover:text-ink">
                                                {showPass ? <EyeOff className="h-5 w-5" strokeWidth={1.5} /> : <Eye className="h-5 w-5" strokeWidth={1.5} />}
                                            </button>
                                        </div>
                                        <PasswordStrengthBar password={passwordValue} />
                                        <FieldError name="password" />
                                    </div>

                                    <div>
                                        <Label htmlFor="confirmPassword" className={labelCls}>{t('auth.confirmPassword')} *</Label>
                                        <div className="relative">
                                            <Input id="confirmPassword" type={showConf ? 'text' : 'password'} placeholder="Re-enter password"
                                                {...register('confirmPassword')} className={`${fieldCls('confirmPassword')} pr-14`} />
                                            <button type="button" suppressHydrationWarning aria-label={showConf ? 'Hide password' : 'Show password'} onClick={() => setShowConf(v => !v)}
                                                className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-ink-3 transition-colors duration-150 hover:text-ink">
                                                {showConf ? <EyeOff className="h-5 w-5" strokeWidth={1.5} /> : <Eye className="h-5 w-5" strokeWidth={1.5} />}
                                            </button>
                                        </div>
                                        <FieldError name="confirmPassword" />
                                    </div>
                                </div>
                            </div>

                            <Button
                                type="submit"
                                size="lg"
                                className="h-14 w-full rounded-[10px] text-lg font-medium"
                                disabled={isSubmitting || !verified}
                            >
                                {isSubmitting
                                    ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t('auth.creatingAccount')}</>
                                    : !verified
                                    ? (verifyBy === 'email' ? 'Verify email to continue' : 'Verify your number to continue')
                                    : t(role === 'owner' ? 'auth.createOwnerAccount' : 'auth.createFarmerAccount')}
                            </Button>
                        </form>

                        <p className="mt-5 text-center text-base text-ink-2">
                            {t('auth.alreadyHaveAccount')}{' '}
                            <Link href="/login" className="text-field hover:text-field-hover hover:underline">{t('auth.signIn')}</Link>
                        </p>

                        <NeedHelpButton />

                        <p className="mt-4 text-center text-sm leading-relaxed text-ink-3">
                            {t('register.termsAgreement')}{' '}
                            <Link href="/" className="underline underline-offset-4 hover:text-ink">{t('register.termsOfService')}</Link>
                            {' '}{t('register.and')}{' '}
                            <Link href="/" className="underline underline-offset-4 hover:text-ink">{t('register.privacyPolicy')}</Link>.
                        </p>
                    </div>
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
