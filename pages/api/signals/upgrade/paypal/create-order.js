import {
  createSignalsAdminClient,
  getSignalsPayPalConfig,
  getSignalsUser,
  paypalAccessToken,
  paypalRequest,
  findPayPalApprovalUrl
} from '../../../../../lib/signals-lifetime-paypal';

const PRICE = { amount: '2.00', currency: 'EUR', cents: 200 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  let admin;
  let purchaseId = null;
  try {
    admin = createSignalsAdminClient();
    const { user, error: authError } = await getSignalsUser(admin, req);
    if (!user) return res.status(401).json({ error: authError });

    const config = getSignalsPayPalConfig();
    if (!config.enabled) return res.status(503).json({ error: config.reason || 'PayPal non disponibile.' });

    const { data: active, error: activeError } = await admin.from('signals_lifetime_unlocks')
      .select('id,paid_at').eq('user_id', user.id).eq('product_code', 'SIGNALS_LIFETIME')
      .eq('status', 'active').maybeSingle();
    if (activeError && (activeError.code === '42P01' || activeError.code === 'PGRST205')) {
      return res.status(503).json({ error: 'La licenza Signals non è ancora installata sul database.' });
    }
    if (activeError) throw activeError;
    if (active) return res.status(200).json({ ok: true, unlocked: true, alreadyUnlocked: true });

    const accessToken = await paypalAccessToken(config);
    const { data: pending, error: pendingError } = await admin.from('signals_lifetime_unlocks')
      .select('id,provider_order_id,created_at,status')
      .eq('user_id', user.id).eq('product_code', 'SIGNALS_LIFETIME')
      .eq('status', 'pending').maybeSingle();
    if (pendingError) throw pendingError;

    if (pending) {
      const ageMs = Date.now() - new Date(pending.created_at).getTime();
      if (ageMs < 10 * 60 * 1000 && pending.provider_order_id) {
        try {
          const order = await paypalRequest(config, accessToken, '/v2/checkout/orders/' + encodeURIComponent(pending.provider_order_id));
          const approvalUrl = findPayPalApprovalUrl(order);
          if (approvalUrl) return res.status(200).json({ ok: true, approvalUrl, paypalOrderId: pending.provider_order_id, reused: true });
        } catch {}
      }
      if (ageMs < 2 * 60 * 1000 && !pending.provider_order_id) {
        return res.status(409).json({ error: 'Pagamento già in preparazione. Ripeti tra poco.' });
      }
      const { error: expireError } = await admin.from('signals_lifetime_unlocks')
        .update({ status: 'failed', updated_at: new Date().toISOString(), metadata: { expired: true } })
        .eq('id', pending.id).eq('status', 'pending');
      if (expireError) throw expireError;
    }

    const { data: purchase, error: insertError } = await admin.from('signals_lifetime_unlocks')
      .insert({
        user_id: user.id,
        product_code: 'SIGNALS_LIFETIME',
        price_cents: PRICE.cents,
        currency: PRICE.currency,
        status: 'pending',
        provider: 'paypal',
        metadata: { product: 'RiverSpaceSignals lifetime unlock', price_cents: PRICE.cents }
      })
      .select('id')
      .single();
    if (insertError) {
      if (insertError.code === '23505') return res.status(409).json({ error: 'Esiste già una richiesta di pagamento Signals in corso.' });
      throw insertError;
    }
    purchaseId = purchase.id;

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.riverspend.com').replace(/\/$/, '');
    const order = await paypalRequest(config, accessToken, '/v2/checkout/orders', {
      method: 'POST',
      requestId: 'signals-lifetime-' + purchase.id,
      body: {
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: purchase.id,
          custom_id: purchase.id,
          description: 'RiverSpaceSignals · Sblocco a vita',
          amount: { currency_code: PRICE.currency, value: PRICE.amount }
        }],
        application_context: {
          brand_name: 'RiverSpaceSignals',
          user_action: 'PAY_NOW',
          return_url: siteUrl + '/riverspace-signals?signals_upgrade=success',
          cancel_url: siteUrl + '/riverspace-signals?signals_upgrade=cancel&purchase_id=' + encodeURIComponent(purchase.id)
        }
      }
    });
    const approvalUrl = findPayPalApprovalUrl(order);
    if (!order?.id || !approvalUrl) throw new Error('PayPal non ha restituito un collegamento di approvazione valido.');

    const { error: updateError } = await admin.from('signals_lifetime_unlocks')
      .update({
        provider_order_id: String(order.id),
        updated_at: new Date().toISOString(),
        metadata: { product: 'RiverSpaceSignals lifetime unlock', price_cents: PRICE.cents, paypal_status: order.status || 'CREATED' }
      })
      .eq('id', purchase.id).eq('status', 'pending');
    if (updateError) throw updateError;

    return res.status(200).json({ ok: true, approvalUrl, paypalOrderId: order.id });
  } catch (error) {
    if (admin && purchaseId) {
      await admin.from('signals_lifetime_unlocks')
        .update({ status: 'failed', updated_at: new Date().toISOString(), metadata: { setup_error: String(error?.message || 'unknown').slice(0, 300) } })
        .eq('id', purchaseId).eq('status', 'pending');
    }
    return res.status(502).json({ error: error?.message || 'Impossibile avviare il pagamento Signals.' });
  }
}
