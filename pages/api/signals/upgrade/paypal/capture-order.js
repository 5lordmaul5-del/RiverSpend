import {
  createSignalsAdminClient,
  getSignalsPayPalConfig,
  getSignalsUser,
  paypalAccessToken,
  paypalRequest,
  findPayPalCapture
} from '../../../../../lib/signals-lifetime-paypal';

function verifyPurchaseUnit(order, purchaseId) {
  return (order?.purchase_units || []).find((unit) =>
    String(unit?.reference_id || '') === String(purchaseId) ||
    String(unit?.custom_id || '') === String(purchaseId)
  ) || null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  try {
    const admin = createSignalsAdminClient();
    const { user, error: authError } = await getSignalsUser(admin, req);
    if (!user) return res.status(401).json({ error: authError });

    const paypalOrderId = String(req.body?.paypalOrderId || '').trim();
    if (!paypalOrderId || paypalOrderId.length > 128) {
      return res.status(400).json({ error: 'Riferimento PayPal non valido.' });
    }

    const { data: purchase, error: purchaseError } = await admin.from('signals_lifetime_unlocks')
      .select('id,user_id,status,provider_order_id,provider_capture_id,price_cents,currency')
      .eq('user_id', user.id)
      .eq('product_code', 'SIGNALS_LIFETIME')
      .eq('provider', 'paypal')
      .eq('provider_order_id', paypalOrderId)
      .maybeSingle();
    if (purchaseError) {
      if (purchaseError.code === '42P01' || purchaseError.code === 'PGRST205') {
        return res.status(503).json({ error: 'La licenza Signals non è ancora installata sul database.' });
      }
      throw purchaseError;
    }
    if (!purchase) return res.status(404).json({ error: 'Pagamento Signals non associato a questo account.' });
    if (purchase.status === 'active') return res.status(200).json({ ok: true, unlocked: true, alreadyUnlocked: true });
    if (purchase.status !== 'pending') return res.status(409).json({ error: 'La richiesta di pagamento non è più attiva.' });

    const config = getSignalsPayPalConfig();
    if (!config.enabled) return res.status(503).json({ error: config.reason || 'PayPal non disponibile.' });
    const accessToken = await paypalAccessToken(config);

    const paypalOrder = await paypalRequest(config, accessToken, '/v2/checkout/orders/' + encodeURIComponent(paypalOrderId));
    const paypalUnit = verifyPurchaseUnit(paypalOrder, purchase.id);
    if (!paypalUnit) return res.status(409).json({ error: 'Il riferimento PayPal non corrisponde alla licenza Signals.' });

    let completedOrder = paypalOrder;
    if (paypalOrder.status !== 'COMPLETED') {
      if (paypalOrder.status !== 'APPROVED') {
        return res.status(409).json({ error: 'PayPal non ha ancora approvato il pagamento. Completa prima il passaggio PayPal.' });
      }
      completedOrder = await paypalRequest(config, accessToken,
        '/v2/checkout/orders/' + encodeURIComponent(paypalOrderId) + '/capture', {
          method: 'POST',
          requestId: 'signals-lifetime-capture-' + paypalOrderId,
          body: {}
        });
    }

    const found = findPayPalCapture(completedOrder);
    if (!found?.capture?.id || found.capture.status !== 'COMPLETED') {
      return res.status(409).json({ error: 'PayPal non ha confermato una cattura completata.' });
    }
    if (String(found.unit?.reference_id || found.unit?.custom_id || '') !== String(purchase.id)) {
      return res.status(409).json({ error: 'Riferimento della cattura non corrispondente.' });
    }
    const capturedAmount = Number(found.capture.amount?.value);
    const capturedCurrency = String(found.capture.amount?.currency_code || '').toUpperCase();
    if (Math.round(capturedAmount * 100) !== 200 || capturedCurrency !== 'EUR') {
      return res.status(409).json({ error: 'Importo o valuta PayPal diversi dalla licenza Signals da 2,00 EUR.' });
    }

    const idempotencyKey = 'signals-lifetime-' + String(found.capture.id);
    const { data: paymentOrder, error: paymentOrderError } = await admin.from('payment_orders').upsert({
      user_id: user.id,
      order_reference: 'SIGNALS-LIFETIME:' + purchase.id,
      amount: 2.00,
      currency: 'EUR',
      status: 'paid',
      provider: 'paypal',
      provider_order_id: paypalOrderId,
      idempotency_key: idempotencyKey,
      metadata: {
        product_code: 'SIGNALS_LIFETIME',
        signals_unlock_id: purchase.id,
        paypal_order_id: paypalOrderId,
        paypal_capture_id: found.capture.id,
        test_mode: config.mode !== 'live'
      }
    }, { onConflict: 'idempotency_key' }).select('id').single();
    if (paymentOrderError) throw paymentOrderError;

    const { data: existingTransaction, error: transactionLookupError } = await admin.from('payment_transactions')
      .select('id')
      .eq('payment_order_id', paymentOrder.id)
      .eq('provider', 'paypal')
      .eq('provider_transaction_id', String(found.capture.id))
      .eq('type', 'payment')
      .maybeSingle();
    if (transactionLookupError) throw transactionLookupError;
    if (!existingTransaction) {
      const { error: transactionError } = await admin.from('payment_transactions').insert({
        payment_order_id: paymentOrder.id,
        user_id: user.id,
        provider: 'paypal',
        provider_transaction_id: String(found.capture.id),
        type: 'payment',
        status: 'succeeded',
        amount: 2.00,
        currency: 'EUR',
        raw_reference: {
          paypal_order_id: paypalOrderId,
          paypal_capture_id: found.capture.id,
          signals_unlock_id: purchase.id
        }
      });
      if (transactionError) throw transactionError;
    }

    const { data: source, error: sourceError } = await admin.from('rs_revenue_sources')
      .select('id').eq('code', 'SIGNALS_LIFETIME_LICENSE').eq('active', true).maybeSingle();
    if (sourceError) throw sourceError;

    let movementId = null;
    const { data: existingMovement, error: movementLookupError } = await admin.from('rs_treasury_movements')
      .select('id').eq('payment_id', paymentOrder.id).maybeSingle();
    if (movementLookupError) throw movementLookupError;
    if (existingMovement) {
      movementId = existingMovement.id;
    } else {
      const { data: movement, error: movementError } = await admin.from('rs_treasury_movements').insert({
        order_id: 'SIGNALS-LIFETIME:' + purchase.id,
        payment_id: paymentOrder.id,
        gross_amount: 2.00,
        currency: 'EUR',
        status: 'reserved',
        revenue_source_id: source?.id || null,
        source_reference: String(found.capture.id),
        description: 'RiverSpaceSignals · licenza digitale a vita',
        metadata: { provider: 'paypal', capture_id: found.capture.id, provider_mode: config.mode }
      }).select('id').single();
      if (movementError) throw movementError;
      movementId = movement.id;
    }

    const { data: riverAccount, error: accountError } = await admin.from('rs_treasury_accounts')
      .select('id').eq('code', 'RIVERSPEND').eq('active', true).maybeSingle();
    if (accountError) throw accountError;
    if (!riverAccount) throw new Error('Conto RiverSpend Treasury non configurato.');

    const { data: existingAllocation, error: allocationLookupError } = await admin.from('rs_treasury_allocations')
      .select('id').eq('movement_id', movementId).eq('account_id', riverAccount.id).maybeSingle();
    if (allocationLookupError) throw allocationLookupError;
    if (!existingAllocation) {
      const { error: allocationError } = await admin.from('rs_treasury_allocations').insert({
        movement_id: movementId,
        account_id: riverAccount.id,
        amount: 2.00,
        currency: 'EUR',
        allocation_type: 'river_spend',
        payout_status: 'reserved'
      });
      if (allocationError) throw allocationError;
    }

    const { data: activated, error: activateError } = await admin.from('signals_lifetime_unlocks').update({
      status: 'active',
      provider_capture_id: String(found.capture.id),
      paid_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      metadata: {
        product: 'RiverSpaceSignals lifetime unlock',
        price_cents: 200,
        paypal_order_id: paypalOrderId,
        paypal_capture_id: found.capture.id,
        riverpay_payment_order_id: paymentOrder.id,
        treasury_movement_id: movementId
      }
    }).eq('id', purchase.id).eq('user_id', user.id).eq('status', 'pending').select('id').maybeSingle();
    if (activateError) throw activateError;
    if (!activated) {
      // A concurrent capture may have finalized this purchase. Re-read the owner-scoped state.
      const { data: finalState, error: finalStateError } = await admin.from('signals_lifetime_unlocks')
        .select('status,provider_capture_id').eq('id', purchase.id).eq('user_id', user.id).maybeSingle();
      if (finalStateError) throw finalStateError;
      if (finalState?.status !== 'active' || finalState.provider_capture_id !== String(found.capture.id)) {
        return res.status(409).json({ error: 'La licenza non è stata attivata; verifica il pagamento prima di riprovare.' });
      }
    }

    return res.status(200).json({
      ok: true,
      unlocked: true,
      priceCents: 200,
      currency: 'EUR',
      paymentId: String(found.capture.id),
      purchasedAt: new Date().toISOString()
    });
  } catch (error) {
    return res.status(502).json({ error: error?.message || 'Impossibile confermare la licenza Signals.' });
  }
}
