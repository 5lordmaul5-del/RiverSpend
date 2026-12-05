const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Resolve an authenticated Supabase user into a RiverLive principal only
 * after verifying that the user is an active member of the requested group.
 * The caller must obtain user from getSignalsUser(admin, req), never req.body.
 */
export async function resolveSpaceSignalsPrincipal({ admin, user, conversationId }) {
  if (!admin || !user || typeof user.id !== 'string' || !user.id) {
    return { ok: false, error: 'unauthenticated' };
  }
  if (typeof conversationId !== 'string' || !UUID_PATTERN.test(conversationId)) {
    return { ok: false, error: 'invalid_conversation_id' };
  }

  const { data: conversation, error: conversationError } = await admin
    .from('rs_chat_conversations')
    .select('id,conversation_type')
    .eq('id', conversationId)
    .eq('conversation_type', 'group')
    .maybeSingle();

  if (conversationError) return { ok: false, error: 'conversation_lookup_failed' };
  if (!conversation) return { ok: false, error: 'group_not_found' };

  const { data: membership, error: membershipError } = await admin
    .from('rs_chat_conversation_members')
    .select('conversation_id,member_role')
    .eq('conversation_id', conversationId)
    .eq('user_id', user.id)
    .is('left_at', null)
    .maybeSingle();

  if (membershipError) return { ok: false, error: 'membership_lookup_failed' };
  if (!membership) return { ok: false, error: 'not_active_group_member' };

  const role = ['owner', 'admin'].includes(membership.member_role)
    ? membership.member_role
    : 'member';

  return {
    ok: true,
    principal: Object.freeze({
      authenticated: true,
      userId: user.id,
      conversationId,
      role
    })
  };
}
