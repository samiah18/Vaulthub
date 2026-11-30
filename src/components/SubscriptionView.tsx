import React, { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  CreditCard,
  HardDrive,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  Clock,
  XCircle,
  Receipt,
} from 'lucide-react';
import {
  PaymentTransaction,
  StudentUser,
  SubscriptionPlan,
  SubscriptionPlanCode,
} from '../types';
import { subscriptionsApi } from '../api';
import { formatBytes, formatDateTime } from '../utils/formatters';

interface SubscriptionViewProps {
  user: StudentUser;
  usedBytes: number;
  paymentBanner?: { type: 'success' | 'info' | 'error'; message: string } | null;
  onClearBanner?: () => void;
  onUserUpdated: (user: StudentUser) => void;
  onRefreshVault: () => Promise<void>;
  onToast: (message: string) => void;
}

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({
  user,
  usedBytes,
  paymentBanner,
  onClearBanner,
  onUserUpdated,
  onRefreshVault,
  onToast,
}) => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [xenditConfigured, setXenditConfigured] = useState<boolean>(true);
  const [gatewayMode, setGatewayMode] = useState<'live' | 'test'>('test');
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [checkingOutPlan, setCheckingOutPlan] = useState<SubscriptionPlanCode | null>(null);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBillingData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [plansRes, txns] = await Promise.all([
        subscriptionsApi.getPlans(),
        subscriptionsApi.getTransactions(),
      ]);
      setPlans(plansRes.plans);
      setXenditConfigured(plansRes.xenditConfigured);
      setGatewayMode(plansRes.mode);
      setTransactions(txns);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load subscription plans right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  const handleSelectPlan = async (plan: SubscriptionPlan) => {
    setErrorMsg(null);
    setCheckingOutPlan(plan.code);
    try {
      const { checkoutUrl } = await subscriptionsApi.createCheckout(plan.code);
      onToast(
        `Redirecting to Xendit ${gatewayMode === 'live' ? '' : 'Test Mode '}Hosted Checkout...`
      );
      window.location.href = checkoutUrl;
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create Xendit payment session.');
      setCheckingOutPlan(null);
    }
  };

  const handleVerifyTransaction = async (referenceNumber: string) => {
    setVerifyingRef(referenceNumber);
    setErrorMsg(null);
    try {
      const result = await subscriptionsApi.verifyPayment(referenceNumber);
      if (result.verified && result.user) {
        onUserUpdated(result.user);
        await onRefreshVault();
        onToast(
          result.upgraded
            ? `Payment confirmed! Storage upgraded to ${formatBytes(result.user.storageQuotaBytes)}.`
            : 'Payment is already confirmed and your storage is active.'
        );
      } else {
        onToast(result.detail || 'Payment is still pending confirmation from Xendit.');
      }
      await loadBillingData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to verify payment with Xendit.');
    } finally {
      setVerifyingRef(null);
    }
  };

  const formatPeso = (centavos: number) => {
    if (centavos === 0) return '₱0';
    return `₱${(centavos / 100).toLocaleString('en-PH', {
      minimumFractionDigits: centavos % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const currentPlanCode: SubscriptionPlanCode =
    user.planCode ||
    (user.storageQuotaBytes >= 5 * 1024 * 1024 * 1024
      ? 'pro'
      : user.storageQuotaBytes >= 2 * 1024 * 1024 * 1024
        ? 'standard'
        : 'free');

  const usedPercent = Math.min(
    100,
    Math.round((usedBytes / (user.storageQuotaBytes || 1)) * 1000) / 10
  );

  const getStatusBadge = (status: PaymentTransaction['status']) => {
    switch (status) {
      case 'PAID':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            Paid
          </span>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3" />
            Pending
          </span>
        );
      case 'CANCELLED':
      case 'FAILED':
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3 h-3" />
            {status.charAt(0) + status.slice(1).toLowerCase()}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Return-URL Verification Banner */}
      {paymentBanner && (
        <div
          className={`p-4 rounded-2xl border flex items-start justify-between gap-3 text-xs ${
            paymentBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : paymentBanner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50 border-indigo-200 text-indigo-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {paymentBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="font-medium leading-relaxed">{paymentBanner.message}</span>
          </div>
          {onClearBanner && (
            <button
              type="button"
              onClick={onClearBanner}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Xendit Not Configured Notice */}
      {!isLoading && !xenditConfigured && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Xendit Secret API Key is not configured yet.</p>
            <p className="text-amber-800 leading-relaxed">
              Add <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">XENDIT_SECRET_KEY</code> (Test Mode key starting with{' '}
              <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">xnd_development_</code>) and{' '}
              <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">XENDIT_WEBHOOK_TOKEN</code> to your{' '}
              <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">.env</code> file and restart the server to create live Xendit Payment Sessions.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Current Plan Summary */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-slate-900">Storage Subscription Plans</h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Sparkles className="w-3 h-3" />
              {currentPlanCode === 'pro'
                ? 'Pro Academic (5 GB)'
                : currentPlanCode === 'standard'
                  ? 'Standard Student (2 GB)'
                  : 'Free Student (500 MB)'}
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
              {gatewayMode === 'live' ? 'Xendit Live' : 'Xendit Test Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Upgrade your encrypted academic vault capacity securely via Xendit Hosted Checkout. Storage capacity updates automatically only after server-side payment verification.
          </p>
        </div>

        <div className="min-w-[220px] bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
              Current Quota
            </span>
            <span className="font-mono text-[11px] text-slate-500">{usedPercent}% used</span>
          </div>
          <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${usedPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>{formatBytes(usedBytes)} used</span>
            <span className="font-semibold text-slate-800">{formatBytes(user.storageQuotaBytes)}</span>
          </div>
        </div>
      </div>

      {/* Plan Cards Grid */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-500">
          Loading storage plans...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const isCurrent = currentPlanCode === plan.code;
            const isAlreadyIncluded = user.storageQuotaBytes >= plan.storageQuotaBytes;
            const isBusy = checkingOutPlan === plan.code;

            return (
              <div
                key={plan.code}
                className={`bg-white rounded-2xl p-6 flex flex-col justify-between transition-all ${
                  plan.isPopular
                    ? 'border-2 border-indigo-600 shadow-md relative'
                    : 'border border-slate-200 shadow-xs'
                }`}
              >
                {plan.isPopular && (
                  <span className="absolute -top-3 right-5 bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs">
                    Most Popular
                  </span>
                )}

                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {plan.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-slate-900 font-mono">
                        {formatPeso(plan.priceCentavos)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {plan.priceCentavos === 0 ? 'forever' : 'PHP · one-time upgrade'}
                      </span>
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>{formatBytes(plan.storageQuotaBytes)} Encrypted Vault</span>
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-600 pt-1">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100">
                  {isCurrent ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default"
                    >
                      Current Active Plan
                    </button>
                  ) : isAlreadyIncluded ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200 cursor-default"
                    >
                      Included in Current Tier
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || !xenditConfigured}
                      onClick={() => handleSelectPlan(plan)}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        plan.isPopular
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                          : 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Creating Xendit Session...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Upgrade via Xendit</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Security Guarantee Notice */}
      <div className="bg-slate-900 text-slate-200 rounded-2xl p-5 flex items-start gap-3.5 text-xs">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold text-white">Server-Verified Xendit Payment Security</div>
          <p className="text-slate-400 leading-relaxed">
            VaultHub never upgrades storage based on browser redirects alone. Every payment is verified server-side against Xendit&apos;s Payment Sessions API (via <code className="font-mono text-slate-200">x-callback-token</code> webhooks and direct <code className="font-mono text-slate-200">GET /sessions/:id</code> verification) checking COMPLETED status, exact PHP amount, currency, and student ownership.
          </p>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-indigo-600" />
              <span>Payment Transaction History</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Recorded Xendit Payment Session references, payment statuses, and confirmed storage upgrades.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadBillingData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {transactions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
            No payment transactions recorded yet. Select a storage plan above to initiate a Xendit Test Mode checkout.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-500 font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Reference No.</th>
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Amount</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {transactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                      {txn.referenceNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {txn.planName}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatPeso(txn.amountCentavos)} {txn.currency}
                    </td>
                    <td className="py-3 px-4 text-slate-500 capitalize whitespace-nowrap">
                      {txn.paymentMethod ? txn.paymentMethod.replace(/_/g, ' ') : 'Xendit Checkout'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{getStatusBadge(txn.status)}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDateTime(txn.paidAt || txn.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {txn.status === 'PENDING' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={verifyingRef === txn.referenceNumber}
                            onClick={() => handleVerifyTransaction(txn.referenceNumber)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {verifyingRef === txn.referenceNumber ? 'Verifying...' : 'Verify Status'}
                          </button>
                          {txn.checkoutUrl && (
                            <a
                              href={txn.checkoutUrl}
                              className="p-1 text-slate-400 hover:text-indigo-600"
                              title="Resume Xendit Checkout"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-mono">
                          {txn.xenditPaymentId
                            ? txn.xenditPaymentId.slice(0, 14) + '…'
                            : txn.xenditSessionId
                              ? txn.xenditSessionId.slice(0, 14) + '…'
                              : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
