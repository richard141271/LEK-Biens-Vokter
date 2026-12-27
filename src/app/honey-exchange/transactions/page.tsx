'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft, TrendingUp, Calendar } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';

type Trade = {
  id: string;
  type: 'buy' | 'sell';
  amount: number;
  price_per_kg: number;
  total: number;
  product: string;
  date: string;
  counterparty: string;
  currency: string;
  status: string;
};

export default function TradingOverviewPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const handleConfirmPayment = async (txId: string) => {
    setConfirmingId(txId);
    try {
      const user = await getUserWithSessionFallback(supabase);
      if (!user) {
        router.push('/login');
        return;
      }
      const { error } = await supabase.rpc('confirm_honey_payment', {
        p_tx_id: txId,
        p_confirmer_id: user.id,
      });
      if (error) throw error;
      setTrades(prev => prev.map(t => t.id === txId ? { ...t, status: 'paid' } : t));
    } catch (e: any) {
      alert('Kunne ikke bekrefte betaling: ' + (e?.message || 'Ukjent feil'));
    } finally {
      setConfirmingId(null);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      try {
        const user = await getUserWithSessionFallback(supabase);
        if (!user) {
          router.push('/login');
          return;
        }

        const { data, error } = await supabase
          .from('honey_transactions')
          .select(`
            id,
            amount_kg,
            total_price,
            currency,
            status,
            created_at,
            buyer_id,
            seller_id,
            honey_listings (honey_type, price_per_kg),
            buyer:profiles!honey_transactions_buyer_id_fkey(full_name),
            seller:profiles!honey_transactions_seller_id_fkey(full_name)
          `)
          .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
          .order('created_at', { ascending: false });

        if (error) throw error;

        const mapped: Trade[] = (data || []).map((t: any) => {
          const isBuyer = t.buyer_id === user.id;
          return {
            id: t.id,
            type: isBuyer ? 'buy' : 'sell',
            amount: t.amount_kg,
            price_per_kg: t.honey_listings?.price_per_kg || 0,
            total: t.total_price,
            product: t.honey_listings?.honey_type || 'Ukjent',
            date: t.created_at,
            counterparty: isBuyer
              ? (t.seller?.full_name || 'Ukjent selger')
              : (t.buyer?.full_name || 'Ukjent kjøper'),
            currency: t.currency || 'NOK',
            status: t.status,
          };
        });

        if (isMounted) setTrades(mapped);
      } catch (e: any) {
        if (isMounted) setError(e?.message || 'Kunne ikke laste transaksjoner');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load().catch(() => {});
    return () => { isMounted = false; };
  }, [supabase, router]);

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Header */}
      <div className="bg-gray-900 text-white pt-8 pb-16 px-4 relative overflow-hidden">
        <div className="max-w-4xl mx-auto relative z-10">
          <button
            onClick={() => router.back()}
            className="mb-6 flex items-center gap-2 text-white/60 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            Tilbake
          </button>

          <div className="flex items-center gap-4">
            <div className="bg-white/10 p-4 rounded-2xl backdrop-blur-sm">
              <TrendingUp className="w-10 h-10 text-green-400" />
            </div>
            <div>
              <h1 className="text-4xl font-bold mb-2">Trading Oversikt</h1>
              <p className="text-gray-400 text-lg">
                Dine kjøp og salg på Honningbørsen
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 -mt-8 relative z-20">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-200">
          {loading ? (
            <div className="p-12 text-center text-gray-500">Laster transaksjoner...</div>
          ) : error ? (
            <div className="p-12 text-center text-red-500">{error}</div>
          ) : trades.length === 0 ? (
            <div className="p-12 text-center text-gray-500">
              Ingen transaksjoner ennå.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 text-gray-500 uppercase text-xs font-bold">
                  <tr>
                    <th className="p-4">Dato</th>
                    <th className="p-4">Type</th>
                    <th className="p-4">Vare</th>
                    <th className="p-4 text-right">Mengde</th>
                    <th className="p-4 text-right">Pris/kg</th>
                    <th className="p-4 text-right">Total</th>
                    <th className="p-4">Motpart</th>
                    <th className="p-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {trades.map((trade) => (
                    <tr key={trade.id} className="hover:bg-gray-50 transition-colors">
                      <td className="p-4 text-sm text-gray-500 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4" />
                          {new Date(trade.date).toLocaleDateString('nb-NO')}
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase ${
                          trade.type === 'buy' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                        }`}>
                          {trade.type === 'buy' ? 'Kjøp' : 'Salg'}
                        </span>
                      </td>
                      <td className="p-4 font-bold text-gray-900">{trade.product}</td>
                      <td className="p-4 text-right">{trade.amount} kg</td>
                      <td className="p-4 text-right">{trade.price_per_kg},-</td>
                      <td className="p-4 text-right font-bold text-gray-900">
                        {trade.total.toLocaleString('nb-NO')} {trade.currency}
                      </td>
                      <td className="p-4 text-sm text-gray-500">
                        {trade.type === 'buy' ? `Fra: ${trade.counterparty}` : `Til: ${trade.counterparty}`}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col gap-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium w-fit ${
                            trade.status === 'paid' ? 'bg-green-100 text-green-700' :
                            trade.status === 'pending_payment' ? 'bg-amber-100 text-amber-700' :
                            trade.status === 'completed' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {trade.status}
                          </span>
                          {trade.type === 'buy' && trade.status === 'pending_payment' && (
                            <button
                              onClick={() => handleConfirmPayment(trade.id)}
                              disabled={confirmingId === trade.id}
                              className="text-xs bg-green-600 text-white px-3 py-1 rounded-lg hover:bg-green-700 disabled:opacity-50"
                            >
                              {confirmingId === trade.id ? 'Bekrefter...' : 'Bekreft betaling'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-6 text-center text-gray-400 text-sm">
          <p>Viser {trades.length} transaksjon{trades.length === 1 ? '' : 'er'}.</p>
        </div>
      </div>
    </div>
  );
}
