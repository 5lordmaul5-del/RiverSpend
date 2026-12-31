import { riverPayStripe, riverPayUser, riverPayCustomer, fail } from '../../../../lib/riverpay/stripe-server';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const auth = await riverPayUser(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    const stripe = riverPayStripe();
    const customer = await riverPayCustomer(auth.admin, auth.user, stripe);
    const [invoiceRows, orderRows] = await Promise.all([
      auth.admin.from('rs_pay_invoices').select('provider_invoice_id,provider_subscription_id,service_code,status,amount_due_minor,amount_paid_minor,currency,hosted_invoice_url,invoice_pdf_url,period_start,period_end,paid_at,created_at').eq('user_id', auth.user.id).order('created_at', { ascending: false }).limit(50),
      auth.admin.from('payment_orders').select('id,order_reference,amount,currency,status,provider,provider_order_id,created_at').eq('user_id', auth.user.id).order('created_at', { ascending: false }).limit(50)
    ]);
    if (invoiceRows.error) throw invoiceRows.error;
    if (orderRows.error) throw orderRows.error;
    const oneTime = await Promise.all((orderRows.data || []).map(async row => {
      let receiptUrl = null;
      if (row.provider === 'stripe' && String(row.provider_order_id || '').startsWith('cs_')) {
        try {
          const session = await stripe.checkout.sessions.retrieve(row.provider_order_id, { expand: ['payment_intent.latest_charge'] });
          const intent = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : null;
          const charge = intent?.latest_charge && typeof intent.latest_charge === 'object' ? intent.latest_charge : null;
          receiptUrl = charge?.receipt_url || null;
        } catch {}
      }
      return {
        id: row.id, kind: 'purchase', reference: row.order_reference || row.id,
        status: row.status, amountMinor: Math.round(Number(row.amount || 0) * 100),
        currency: String(row.currency || 'EUR').toUpperCase(), createdAt: row.created_at, receiptUrl
      };
    }));
    const recurring = (invoiceRows.data || []).map(row => ({
      id: row.provider_invoice_id, kind: 'subscription', reference: row.service_code || row.provider_subscription_id || row.provider_invoice_id,
      status: row.status, amountMinor: row.amount_paid_minor ?? row.amount_due_minor ?? 0,
      currency: row.currency || 'EUR', createdAt: row.created_at,
      receiptUrl: row.hosted_invoice_url || row.invoice_pdf_url || null
    }));
    const history = [...oneTime, ...recurring].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.status(200).json({ history, customerId: customer.id });
  } catch (error) { return fail(res, error); }
}
