import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import ScrollChatLiveStudio from '../components/ScrollChatLiveStudio';
import { normalizeRiverAICategory, rankRiverAIRecommendations, recordRiverAIEvent } from '../lib/river-ai-personalization';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const SPONS_AUDIENCE_LABELS = {
  automatico: 'Consigliato da River AI',
  moda: 'Moda e lifestyle',
  tecnologia: 'Tecnologia e innovazione',
  gaming: 'Gaming e intrattenimento',
  sport: 'Sport e benessere',
  arte: 'Arte e creatività',
  food: 'Cucina e food',
  viaggi: 'Viaggi e tempo libero'
};
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime'
]);

function formatDate(value) {
  try { return new Date(value).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }); }
  catch { return ''; }
}

export default function ScrollChat() {
  const [tab, setTab] = useState('per-te');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('feed');
  const [searchQuery, setSearchQuery] = useState('');
  const [messageRecipient, setMessageRecipient] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [directMessages, setDirectMessages] = useState([]);
  const [activeConversationPeerId, setActiveConversationPeerId] = useState('');
  const [threadMessages, setThreadMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sendingThreadMessage, setSendingThreadMessage] = useState(false);
  const [threadDraft, setThreadDraft] = useState('');
  const threadEndRef = useRef(null);
  const groupSectionRef = useRef(null);
  const [groups, setGroups] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState('');
  const [groupMessages, setGroupMessages] = useState([]);
  const [groupMembers, setGroupMembers] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [groupSearch, setGroupSearch] = useState('');
  const [groupPeople, setGroupPeople] = useState([]);
  const [selectedGroupPeople, setSelectedGroupPeople] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupMessageText, setGroupMessageText] = useState('');
  const [sendingGroupMessage, setSendingGroupMessage] = useState(false);
  const [sendingDirectMessage, setSendingDirectMessage] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [reportReason, setReportReason] = useState('contenuto inappropriato');
  const [liveRooms, setLiveRooms] = useState([]);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveDescription, setLiveDescription] = useState('');
  const [savingLiveRoom, setSavingLiveRoom] = useState(false);
  const [selectedLiveRoom, setSelectedLiveRoom] = useState(null);
  const [preview, setPreview] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [sharedLink, setSharedLink] = useState('');
  const [sharingLink, setSharingLink] = useState(false);
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [profile, setProfile] = useState({ handle: '', display_name: '', bio: '' });
  const [profiles, setProfiles] = useState({});
  const [followedIds, setFollowedIds] = useState([]);
  const [likedIds, setLikedIds] = useState([]);
  const [likeCounts, setLikeCounts] = useState({});
  const [comments, setComments] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [deletingStoryId, setDeletingStoryId] = useState(null);
  const [showSponsPanel, setShowSponsPanel] = useState(false);
  const [sponsPostId, setSponsPostId] = useState('');
  const [sponsBudget, setSponsBudget] = useState('5');
  const [sponsDays, setSponsDays] = useState('3');
  const [sponsAudience, setSponsAudience] = useState('automatico');
  const [sponsDraftReady, setSponsDraftReady] = useState(false);
  const [riverAiEnabled, setRiverAiEnabled] = useState(false);
  const [riverAiMode, setRiverAiMode] = useState('balanced');
  const [riverAiMutedCategories, setRiverAiMutedCategories] = useState([]);
  const [riverAiPreferencesLoading, setRiverAiPreferencesLoading] = useState(false);
  const [riverAiPreferencesSaving, setRiverAiPreferencesSaving] = useState(false);
  const [riverAiEvents, setRiverAiEvents] = useState([]);
  const [postCategory, setPostCategory] = useState('');
  const recordedImpressionsRef = useRef(new Set());
  const recordedVideoWatchesRef = useRef(new Set());
  const pendingVideoWatchesRef = useRef(new Set());
  const selectedSponsPost = posts.find((post) => post.id === sponsPostId && post.user_id === currentUser?.id);
  const fileRef = useRef(null);
  const authUserIdRef = useRef(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
    const { data, error } = await supabase
      .from('rs_scrollchat_posts')
      .select('id,user_id,media_path,media_type,caption,category,created_at')
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) {
      setMessage(error.code === '42P01' || error.code === 'PGRST205'
        ? 'Il servizio ScrollChat deve ancora essere attivato sul database.'
        : 'Non riesco a caricare il feed. Riprova tra poco.');
    } else {
      const rows = (data || []).map((post) => ({
        ...post,
        mediaUrl: supabase.storage.from('scrollchat-media').getPublicUrl(post.media_path).data.publicUrl
      }));
      const { data: linkRows, error: linkError } = await supabase.from('rs_scrollchat_shared_links')
        .select('id,user_id,url,caption,platform,created_at').order('created_at', { ascending: false }).limit(40);
      if (linkError && linkError.code !== '42P01' && linkError.code !== 'PGRST205') throw linkError;
      const combinedRows = [...rows, ...(linkRows || []).map((item) => ({ ...item, media_type: 'link' }))]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 40);
      setPosts(combinedRows);
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData?.session?.user || null;
      setCurrentUser(user);
      if (user) {
        const { data: ownProfile } = await supabase.from('rs_scrollchat_profiles').select('handle,display_name,bio').eq('user_id', user.id).maybeSingle();
        if (ownProfile) setProfile(ownProfile);
        const { data: follows } = await supabase.from('rs_scrollchat_follows').select('following_id').eq('follower_id', user.id);
        setFollowedIds((follows || []).map((row) => row.following_id));
        const { data: likes } = await supabase.from('rs_scrollchat_likes').select('post_id').eq('user_id', user.id);
        setLikedIds((likes || []).map((row) => row.post_id));
      }
      const postUserIds = combinedRows.map((post) => post.user_id);
      const postIds = rows.map((post) => post.id);
      if (postIds.length) {
        const [{ data: likeRows }, { data: commentRows }] = await Promise.all([
          supabase.from('rs_scrollchat_likes').select('post_id').in('post_id', postIds),
          supabase.from('rs_scrollchat_comments').select('id,post_id,user_id,body,created_at').in('post_id', postIds).order('created_at', { ascending: true })
        ]);
        const commentUserIds = (commentRows || []).map((comment) => comment.user_id);
        const profileUserIds = [...new Set([...postUserIds, ...commentUserIds])];
        const { data: profileRows } = profileUserIds.length
          ? await supabase.from('rs_scrollchat_profiles').select('user_id,handle,display_name,bio').in('user_id', profileUserIds)
          : { data: [] };
        const profileMap = {};
        (profileRows || []).forEach((item) => { profileMap[item.user_id] = item; });
        setProfiles(profileMap);
        const counts = {};
        (likeRows || []).forEach((item) => { counts[item.post_id] = (counts[item.post_id] || 0) + 1; });
        setLikeCounts(counts);
        const commentMap = {};
        (commentRows || []).forEach((item) => { (commentMap[item.post_id] ||= []).push(item); });
        setComments(commentMap);
      } else {
        setProfiles({});
        setLikeCounts({});
        setComments({});
      }
    }
    } catch (error) {
      setMessage(error?.message || 'Connessione non disponibile: impossibile caricare il feed. Riprova.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadStories = useCallback(async () => {
    const { data, error } = await supabase.from('rs_scrollchat_stories')
      .select('id,user_id,media_path,media_type,caption,created_at,expires_at')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(40);
    if (error) {
      setMessage(error.code === '42P01' || error.code === 'PGRST205'
        ? 'Le Storie saranno attivate quando il database sarà aggiornato.'
        : 'Non riesco a caricare le Storie.');
      return;
    }
    const storyRows = data || [];
    const storyUserIds = [...new Set(storyRows.map((story) => story.user_id))];
    if (storyUserIds.length) {
      const { data: storyProfiles, error: profileError } = await supabase
        .from('rs_scrollchat_profiles')
        .select('user_id,handle,display_name,bio')
        .in('user_id', storyUserIds);
      if (!profileError && storyProfiles) {
        setProfiles((previous) => ({
          ...previous,
          ...Object.fromEntries(storyProfiles.map((item) => [item.user_id, item]))
        }));
      }
    }
    const signedStories = await Promise.all(storyRows.map(async (story) => {
      const { data: signed, error: signedError } = await supabase.storage
        .from('scrollchat-stories')
        .createSignedUrl(story.media_path, 60);
      if (signedError) {
        console.warn('ScrollChat story URL unavailable:', signedError.message);
        return null;
      }
      return { ...story, mediaUrl: signed.signedUrl };
    }));
    setStories(signedStories.filter(Boolean));
  }, []);

  const clearAccountScopedState = useCallback(() => {
    setProfile({ handle: '', display_name: '', bio: '' });
    setFollowedIds([]);
    setLikedIds([]);
    setCommentDrafts({});
    setShowSponsPanel(false);
    setSponsPostId('');
    setSponsDraftReady(false);
    setPreview('');
    setSelectedFile(null);
    setCaption('');
    if (fileRef.current) fileRef.current.value = '';
  }, []);

  useEffect(() => {
    let alive = true;
    // Keep ScrollChat aligned with the shared SpaceSignals session even when
    // the feed API is unavailable. A newer auth event always wins over the
    // initial getSession() response.
    let authEventReceived = false;
    const syncUser = (nextUser) => {
      const nextUserId = nextUser?.id || null;
      if (authUserIdRef.current !== nextUserId) {
        authUserIdRef.current = nextUserId;
        clearAccountScopedState();
      }
      setCurrentUser(nextUser);
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      authEventReceived = true;
      syncUser(session?.user || null);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        Promise.resolve().then(() => { if (alive) loadFeed(); });
      }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive || authEventReceived) return;
      if (error) setMessage('Ripristino sessione non riuscito: ' + error.message);
      syncUser(data?.session?.user || null);
    }).catch((error) => {
      if (!alive || authEventReceived) return;
      setMessage('Non riesco a ripristinare la sessione: ' + (error?.message || 'errore sconosciuto'));
    });
    return () => {
      alive = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadFeed, clearAccountScopedState]);

  useEffect(() => { loadFeed(); }, [loadFeed]);
  useEffect(() => { loadStories(); }, [loadStories]);
  useEffect(() => { if (tab === 'storie') loadStories(); }, [tab, loadStories]);
  useEffect(() => { if (activeSection === 'gruppi' && currentUser) loadGroups(); }, [activeSection, currentUser]);
  useEffect(() => {
    if (!activeConversationPeerId || !currentUser || activeSection !== 'messaggi') return;
    loadConversationThread(activeConversationPeerId);
    const channel = supabase.channel('scrollchat-dm-' + [currentUser.id, activeConversationPeerId].sort().join('-'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rs_scrollchat_messages' }, (payload) => {
        const row = payload.new;
        if ((row.sender_id === currentUser.id && row.recipient_id === activeConversationPeerId) || (row.sender_id === activeConversationPeerId && row.recipient_id === currentUser.id)) {
          setThreadMessages((previous) => previous.some((item) => item.id === row.id) ? previous : [...previous, row].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeConversationPeerId, currentUser, activeSection]);
  useEffect(() => { threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [threadMessages]);
  useEffect(() => {
    if (activeSection === 'gruppi') {
      groupSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeSection]);
  useEffect(() => {
    if (!activeGroupId || !currentUser) return;
    loadGroupDetails(activeGroupId);
    const channel = supabase.channel('scrollchat-group-' + activeGroupId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rs_chat_messages', filter: 'conversation_id=eq.' + activeGroupId }, (payload) => {
        setGroupMessages((previous) => previous.some((item) => item.id === payload.new.id) ? previous : [...previous, payload.new]);
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeGroupId, currentUser]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function chooseMedia(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setMessage('Formato non supportato. Usa JPG, PNG, WebP, GIF, MP4, WebM o MOV.');
      event.target.value = '';
      return;
    }
    const max = file.type.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > max) {
      setMessage(file.type.startsWith('video/') ? 'Il video supera il limite di 100 MB.' : 'La foto supera il limite di 15 MB.');
      event.target.value = '';
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setSelectedFile(file);
    setMessage('');
  }

  async function saveProfile() {
    if (!currentUser || savingProfile) return;
    setMessage('');
    const handle = profile.handle.trim().replace(/^@/, '');
    const displayName = profile.display_name.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle)) {
      setMessage('Il nome utente deve contenere da 3 a 24 caratteri: solo lettere, numeri e trattino basso.');
      return;
    }
    if (!displayName || displayName.length > 40 || profile.bio.trim().length > 160) {
      setMessage('Controlla il nome pubblico (1-40 caratteri) e la biografia (massimo 160 caratteri).');
      return;
    }
    setSavingProfile(true);
    const payload = {
      user_id: currentUser.id,
      handle,
      display_name: displayName,
      bio: profile.bio.trim(),
      updated_at: new Date().toISOString()
    };
    try {
      const { error } = await supabase.from('rs_scrollchat_profiles').upsert(payload, { onConflict: 'user_id' });
      if (error) {
        setMessage(error.message || 'Salvataggio profilo non riuscito.');
        return;
      }
      setProfiles((prev) => ({ ...prev, [currentUser.id]: payload }));
      setMessage('Profilo ScrollChat salvato.');
    } catch (error) {
      setMessage(error?.message || 'Connessione non disponibile: profilo non salvato. Riprova.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function loadLiveRooms() {
    const { data, error } = await supabase.from('rs_scrollchat_live_rooms')
      .select('id,host_id,title,description,status,created_at,closed_at')
      .order('created_at', { ascending: false }).limit(30);
    if (error) { setMessage('Sale Live non disponibili: serve la nuova migrazione ScrollChat.'); return; }
    setLiveRooms(data || []);
  }

  async function prepareLiveRoom() {
    if (!currentUser) { setMessage('Accedi a ScrollChat per preparare una sala Live.'); return; }
    const title = liveTitle.trim();
    const description = liveDescription.trim();
    if (title.length < 3 || title.length > 80 || description.length > 300) {
      setMessage('Il titolo deve avere 3–80 caratteri e la descrizione massimo 300.'); return;
    }
    setSavingLiveRoom(true);
    const { data, error } = await supabase.from('rs_scrollchat_live_rooms').insert({
      host_id: currentUser.id, title, description, status: 'scheduled'
    }).select('id,host_id,title,description,status,created_at,closed_at').single();
    setSavingLiveRoom(false);
    if (error) { setMessage('Non riesco a preparare la sala. Verifica che la migrazione Live sia stata applicata.'); return; }
    setLiveRooms((prev) => [data, ...prev]);
    setLiveTitle(''); setLiveDescription('');
    setMessage('Sala preparata. La trasmissione video sarà attivata quando sarà collegato il motore Live.');
  }

  async function closeLiveRoom(room) {
    if (!currentUser || room.host_id !== currentUser.id) return;
    const { error } = await supabase.from('rs_scrollchat_live_rooms').update({ status: 'closed', closed_at: new Date().toISOString() }).eq('id', room.id).eq('host_id', currentUser.id);
    if (error) { setMessage('Non riesco a chiudere la sala. Riprova.'); return; }
    setLiveRooms((prev) => prev.map((item) => item.id === room.id ? { ...item, status: 'closed', closed_at: new Date().toISOString() } : item));
    setMessage('Sala chiusa.');
  }

  async function loadNotifications() {
    if (!currentUser) { setMessage('Accedi a ScrollChat per vedere le notifiche.'); return; }
    const { data, error } = await supabase.from('rs_scrollchat_notifications')
      .select('id,actor_id,kind,entity_id,created_at,read_at')
      .eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(50);
    if (error) { setMessage('Notifiche non disponibili: applica la migrazione ScrollChat aggiornata.'); return; }
    setNotifications(data || []);
  }

  async function reportPost(post) {
    if (!currentUser) { setMessage('Accedi per segnalare un contenuto.'); return; }
    const { error } = await supabase.from('rs_scrollchat_reports').insert({
      reporter_id: currentUser.id, target_user_id: post.user_id, post_id: post.id, reason: reportReason
    });
    setMessage(error ? 'Segnalazione non inviata: verifica l’aggiornamento database.' : 'Segnalazione inviata al team di moderazione.');
  }

  async function blockProfile(userId) {
    if (!currentUser) { setMessage('Accedi per bloccare un profilo.'); return; }
    if (userId === currentUser.id) return;
    const { error } = await supabase.from('rs_scrollchat_blocks').insert({ blocker_id: currentUser.id, blocked_id: userId });
    if (error && error.code !== '23505') { setMessage('Blocco non riuscito: verifica l’aggiornamento database.'); return; }
    setPosts((prev) => prev.filter((post) => post.user_id !== userId));
    setFollowedIds((prev) => prev.filter((id) => id !== userId));
    setMessage('Profilo bloccato. I suoi contenuti sono stati rimossi dal feed visualizzato.');
  }

  async function loadDirectMessages() {
    if (!currentUser) { setMessage('Accedi a ScrollChat per usare i messaggi.'); return; }
    const { data, error } = await supabase.from('rs_scrollchat_messages')
      .select('id,sender_id,recipient_id,body,created_at')
      .or('sender_id.eq.' + currentUser.id + ',recipient_id.eq.' + currentUser.id)
      .order('created_at', { ascending: true }).limit(100);
    if (error) { setMessage('Messaggi non disponibili: applica prima l’aggiornamento database ScrollChat.'); return; }
    setDirectMessages(data || []);
    const peerIds = [...new Set((data || []).map((item) => item.sender_id === currentUser.id ? item.recipient_id : item.sender_id).filter(Boolean))];
    if (peerIds.length) {
      const { data: peerProfiles, error: peerProfileError } = await supabase.from('rs_scrollchat_profiles')
        .select('user_id,handle,display_name').in('user_id', peerIds);
      if (!peerProfileError && peerProfiles) setProfiles((previous) => ({ ...previous, ...Object.fromEntries(peerProfiles.map((person) => [person.user_id, person])) }));
    }
  }

  async function loadConversationThread(peerId = activeConversationPeerId) {
    if (!currentUser || !peerId) return;
    setLoadingThread(true);
    const { data, error } = await supabase.from('rs_scrollchat_messages')
      .select('id,sender_id,recipient_id,body,created_at')
      .or('and(sender_id.eq.' + currentUser.id + ',recipient_id.eq.' + peerId + '),and(sender_id.eq.' + peerId + ',recipient_id.eq.' + currentUser.id + ')')
      .order('created_at', { ascending: true }).limit(200);
    if (error) setMessage('Non riesco a caricare questa conversazione. Riprova.');
    else setThreadMessages(data || []);
    setLoadingThread(false);
  }

  async function sendThreadMessage() {
    const body = threadDraft.trim();
    if (!currentUser || !activeConversationPeerId || !body || body.length > 2000 || sendingThreadMessage) return;
    setSendingThreadMessage(true);
    try {
      const { error } = await supabase.from('rs_scrollchat_messages').insert({
        sender_id: currentUser.id, recipient_id: activeConversationPeerId, body
      });
      if (error) throw error;
      setThreadDraft('');
      await Promise.all([loadConversationThread(activeConversationPeerId), loadDirectMessages()]);
    } catch (error) { setMessage(error?.message || 'Invio del messaggio non riuscito.'); }
    finally { setSendingThreadMessage(false); }
  }

  async function sendDirectMessage() {
    if (!currentUser || sendingDirectMessage) { if (!currentUser) setMessage('Accedi a ScrollChat per inviare messaggi.'); return; }
    const handle = messageRecipient.trim().replace(/^@/, '');
    const body = messageText.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle) || !body || body.length > 2000) {
      setMessage('Inserisci un nome utente valido e un messaggio da 1 a 2000 caratteri.'); return;
    }
    setSendingDirectMessage(true);
    try {
      const { data: target, error: targetError } = await supabase.from('rs_scrollchat_profiles')
        .select('user_id,handle').eq('handle', handle).maybeSingle();
      if (targetError || !target) { setMessage('Non trovo questo profilo. Controlla il nome utente.'); return; }
      if (target.user_id === currentUser.id) { setMessage('Non puoi inviare un messaggio a te stesso.'); return; }
      const { error } = await supabase.from('rs_scrollchat_messages').insert({
        sender_id: currentUser.id, recipient_id: target.user_id, body
      });
      if (error) { setMessage('Invio non riuscito. Verifica che la migrazione Messaggi sia stata applicata.'); return; }
      setMessageText('');
      setMessage('Messaggio inviato a @' + target.handle + '.');
      await loadDirectMessages();
    } catch (error) { setMessage(error?.message || 'Invio del messaggio non riuscito.'); }
    finally { setSendingDirectMessage(false); }
  }

  async function loadGroups(selectId = '') {
    if (!currentUser) { setMessage('Accedi a ScrollChat per usare i gruppi.'); return; }
    setLoadingGroups(true);
    try {
      const { data: memberships, error: membershipError } = await supabase
        .from('rs_chat_conversation_members')
        .select('conversation_id,member_role')
        .eq('user_id', currentUser.id).is('left_at', null);
      if (membershipError) throw membershipError;
      const ids = (memberships || []).map((item) => item.conversation_id);
      if (!ids.length) { setGroups([]); setActiveGroupId(''); setGroupMessages([]); setGroupMembers([]); return; }
      const { data, error } = await supabase.from('rs_chat_conversations')
        .select('id,group_name,created_by,group_created_at,last_message_at')
        .in('id', ids).eq('conversation_type', 'group')
        .order('last_message_at', { ascending: false, nullsFirst: false });
      if (error) throw error;
      const membershipById = Object.fromEntries((memberships || []).map((item) => [item.conversation_id, item.member_role]));
      const list = (data || []).map((item) => ({ ...item, my_role: membershipById[item.id] || 'member' }));
      setGroups(list);
      const nextId = selectId || (list.some((item) => item.id === activeGroupId) ? activeGroupId : list[0]?.id || '');
      setActiveGroupId(nextId);
      if (!nextId) { setGroupMessages([]); setGroupMembers([]); }
    } catch (error) { setMessage(error?.message || 'Non riesco a caricare i gruppi.'); }
    finally { setLoadingGroups(false); }
  }

  async function searchGroupPeople() {
    const query = groupSearch.trim();
    if (!currentUser) { setMessage('Accedi a ScrollChat per cercare partecipanti.'); return; }
    if (query.length < 2) { setMessage('Scrivi almeno due caratteri per cercare una persona.'); return; }
    const { data, error } = await supabase.from('profiles')
      .select('id,display_name').ilike('display_name', '%' + query + '%')
      .neq('id', currentUser.id).limit(12);
    if (error) { setMessage('Ricerca persone non disponibile: ' + error.message); return; }
    setGroupPeople(data || []);
  }

  async function createGroup() {
    const name = groupName.trim();
    if (!currentUser) { setMessage('Accedi a ScrollChat per creare un gruppo.'); return; }
    if (name.length < 1 || name.length > 80) { setMessage('Il nome del gruppo deve contenere da 1 a 80 caratteri.'); return; }
    if (!selectedGroupPeople.length) { setMessage('Seleziona almeno una persona da invitare.'); return; }
    setCreatingGroup(true);
    try {
      const { data, error } = await supabase.rpc('signals_create_group', {
        p_name: name, p_member_ids: selectedGroupPeople
      });
      if (error) throw error;
      setGroupName('');
      setGroupSearch('');
      setGroupPeople([]);
      setSelectedGroupPeople([]);
      setMessage('Gruppo creato. Ora puoi iniziare a scrivere.');
      await loadGroups(data);
    } catch (error) { setMessage(error?.message || 'Creazione del gruppo non riuscita.'); }
    finally { setCreatingGroup(false); }
  }

  async function loadGroupDetails(conversationId) {
    if (!conversationId || !currentUser) return;
    const [{ data: messages, error: messageError }, { data: members, error: memberError }] = await Promise.all([
      supabase.from('rs_chat_messages').select('id,conversation_id,sender_id,body,created_at,message_type')
        .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(100),
      supabase.from('rs_chat_conversation_members').select('user_id,member_role,joined_at')
        .eq('conversation_id', conversationId).is('left_at', null)
    ]);
    if (messageError) { setMessage('Messaggi del gruppo non disponibili: ' + messageError.message); return; }
    if (memberError) { setMessage('Elenco partecipanti non disponibile: ' + memberError.message); return; }
    const ids = [...new Set((members || []).map((item) => item.user_id))];
    const { data: people } = ids.length ? await supabase.from('profiles').select('id,display_name').in('id', ids) : { data: [] };
    const names = Object.fromEntries((people || []).map((person) => [person.id, person.display_name || 'Membro']));
    setGroupMessages(messages || []);
    setGroupMembers((members || []).map((member) => ({ ...member, display_name: names[member.user_id] || 'Membro' })));
  }

  async function sendGroupMessage() {
    const body = groupMessageText.trim();
    if (!currentUser || !activeGroupId || !body || body.length > 2000 || sendingGroupMessage) return;
    setSendingGroupMessage(true);
    try {
      const { error } = await supabase.from('rs_chat_messages').insert({
        conversation_id: activeGroupId, sender_id: currentUser.id, body, message_type: 'text'
      });
      if (error) throw error;
      setGroupMessageText('');
      await loadGroupDetails(activeGroupId);
    } catch (error) { setMessage(error?.message || 'Invio del messaggio al gruppo non riuscito.'); }
    finally { setSendingGroupMessage(false); }
  }

  async function addSelectedGroupMembers() {
    if (!activeGroupId || !selectedGroupPeople.length) return;
    const { error } = await supabase.rpc('signals_group_add_members', {
      p_conversation_id: activeGroupId, p_member_ids: selectedGroupPeople
    });
    if (error) { setMessage(error.message || 'Impossibile aggiungere i partecipanti.'); return; }
    setSelectedGroupPeople([]);
    setGroupPeople([]);
    setGroupSearch('');
    setMessage('Partecipanti aggiunti al gruppo.');
    await loadGroupDetails(activeGroupId);
  }

  async function leaveGroup() {
    if (!activeGroupId) return;
    const { error } = await supabase.rpc('signals_group_leave', { p_conversation_id: activeGroupId });
    if (error) { setMessage(error.message || 'Non puoi uscire da questo gruppo.'); return; }
    setMessage('Hai lasciato il gruppo.');
    await loadGroups();
  }

  async function publishSharedLink() {
    const raw = sharedLink.trim();
    if (!currentUser) { setMessage('Accedi a ScrollChat per condividere un link.'); return; }
    let parsed;
    try { parsed = new URL(raw); } catch { setMessage('Incolla un link completo, ad esempio https://…'); return; }
    if (!['http:', 'https:'].includes(parsed.protocol)) { setMessage('Sono ammessi solo link HTTP o HTTPS.'); return; }
    setSharingLink(true);
    try {
      const host = parsed.hostname.replace(/^www\\./, '').toLowerCase();
      const platform = /(^|\\.)youtube\\.com$|(^|\\.)youtu\\.be$/.test(host) ? 'YouTube'
        : /(^|\\.)facebook\\.com$|(^|\\.)fb\\.watch$/.test(host) ? 'Facebook'
        : /(^|\\.)tiktok\\.com$/.test(host) ? 'TikTok'
        : /(^|\\.)instagram\\.com$/.test(host) ? 'Instagram' : host;
      const { error } = await supabase.from('rs_scrollchat_shared_links').insert({ user_id: currentUser.id, url: parsed.href, platform, caption: '' });
      if (error) throw error;
      setSharedLink('');
      setMessage('Link condiviso nel feed ScrollChat.');
      await loadFeed();
    } catch (error) { setMessage(error?.message || 'Condivisione del link non riuscita.'); }
    finally { setSharingLink(false); }
  }

  async function sharePost(post) {
    const shareUrl = typeof window !== 'undefined' ? window.location.origin + '/scrollchat' : '';
    const shareText = post.caption?.trim() || 'Guarda questo contenuto su ScrollChat by RiverSpend';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'ScrollChat by RiverSpend', text: shareText, url: shareUrl });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl + '\\n' + shareText);
        setMessage('Link di ScrollChat copiato: puoi condividerlo.');
      } else {
        setMessage('La condivisione non è supportata da questo browser.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') setMessage('Condivisione non riuscita: riprova.');
    }
  }

  const baseVisiblePosts = posts.filter((post) => {
    const owner = profiles[post.user_id];
    const query = searchQuery.trim().toLocaleLowerCase('it');
    const matchesSearch = !query || [post.caption, owner?.display_name, owner?.handle]
      .some((value) => String(value || '').toLocaleLowerCase('it').includes(query));
    const matchesTab = tab !== 'seguiti' || followedIds.includes(post.user_id);
    return matchesSearch && matchesTab;
  });

  const visiblePosts = riverAiEnabled
    ? rankRiverAIRecommendations(baseVisiblePosts, riverAiEvents, { diversityMode: riverAiMode, mutedCategories: riverAiMutedCategories })
    : baseVisiblePosts;

  async function trackRiverAiEvent({ eventType, contentId = null, category = null, watchSeconds = 0 }) {
    if (!currentUser || !riverAiEnabled) return false;
    const result = await recordRiverAIEvent(supabase, { userId: currentUser.id, surface: 'scrollchat', eventType, contentId, category, watchSeconds });
    if (result.recorded) setRiverAiEvents((previous) => [{ event_type: eventType, category: category ? normalizeRiverAICategory(category) : null, watch_seconds: watchSeconds, created_at: new Date().toISOString() }, ...previous].slice(0, 200));
    return Boolean(result.recorded);
  }

  async function trackVideoWatch(post, seconds) {
    const watchedSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
    if (watchedSeconds < 5 || recordedVideoWatchesRef.current.has(post.id) || pendingVideoWatchesRef.current.has(post.id)) return;
    pendingVideoWatchesRef.current.add(post.id);
    try {
      const recorded = await trackRiverAiEvent({
        eventType: 'watch',
        contentId: post.id,
        category: post.category || null,
        watchSeconds: watchedSeconds
      });
      if (recorded) recordedVideoWatchesRef.current.add(post.id);
    } finally {
      pendingVideoWatchesRef.current.delete(post.id);
    }
  }

  async function saveRiverAiPreferences(next = {}) {
    if (!currentUser) { setMessage('Accedi per gestire la personalizzazione RiverAI.'); return; }
    setRiverAiPreferencesSaving(true);
    const enabled = next.enabled ?? riverAiEnabled;
    const diversityMode = next.diversityMode ?? riverAiMode;
    const mutedCategories = next.mutedCategories ?? riverAiMutedCategories;
    const { error } = await supabase.from('rs_ai_personalization_preferences').upsert({ user_id: currentUser.id, enabled, diversity_mode: diversityMode, muted_categories: mutedCategories, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) setMessage('Non riesco a salvare le preferenze RiverAI. Verifica che la migrazione sia stata attivata.');
    else { setRiverAiEnabled(enabled); setRiverAiMode(diversityMode); setRiverAiMutedCategories(mutedCategories); setMessage(enabled ? 'Personalizzazione RiverAI attivata.' : 'Personalizzazione RiverAI disattivata.'); }
    setRiverAiPreferencesSaving(false);
  }

  useEffect(() => {
    let alive = true;
    async function loadRiverAiPreferences() {
      if (!currentUser) { setRiverAiEnabled(false); setRiverAiEvents([]); return; }
      setRiverAiPreferencesLoading(true);
      const { data: preference, error } = await supabase.from('rs_ai_personalization_preferences').select('enabled,diversity_mode,muted_categories').eq('user_id', currentUser.id).maybeSingle();
      if (!alive) return;
      if (!error && preference) { setRiverAiEnabled(Boolean(preference.enabled)); setRiverAiMode(preference.diversity_mode || 'balanced'); setRiverAiMutedCategories(preference.muted_categories || []); }
      else { setRiverAiEnabled(false); setRiverAiMode('balanced'); setRiverAiMutedCategories([]); }
      if (!error && preference?.enabled) {
        const { data: events } = await supabase.from('rs_ai_personalization_events').select('event_type,category,watch_seconds,created_at').eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(200);
        if (alive) setRiverAiEvents(events || []);
      } else setRiverAiEvents([]);
      if (alive) setRiverAiPreferencesLoading(false);
    }
    loadRiverAiPreferences();
    return () => { alive = false; };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !riverAiEnabled) return;
    const fresh = visiblePosts.filter((post) => !recordedImpressionsRef.current.has(post.id));
    fresh.forEach((post) => recordedImpressionsRef.current.add(post.id));
    fresh.slice(0, 20).forEach((post) => { void trackRiverAiEvent({ eventType: 'impression', contentId: post.id, category: post.category || null }); });
  }, [currentUser, riverAiEnabled, visiblePosts]);

  async function toggleFollow(userId) {
    if (!currentUser) { setMessage('Accedi a ScrollChat per seguire un profilo.'); return; }
    if (userId === currentUser.id) return;
    const isFollowing = followedIds.includes(userId);
    const result = isFollowing
      ? await supabase.from('rs_scrollchat_follows').delete().eq('follower_id', currentUser.id).eq('following_id', userId)
      : await supabase.from('rs_scrollchat_follows').insert({ follower_id: currentUser.id, following_id: userId });
    if (result.error) { setMessage(result.error.message || 'Non riesco ad aggiornare i Seguiti.'); return; }
    setFollowedIds((prev) => isFollowing ? prev.filter((id) => id !== userId) : [...prev, userId]);
    if (!isFollowing) void trackRiverAiEvent({ eventType: 'follow', contentId: userId });
  }

  async function toggleLike(postId) {
    if (!currentUser) { setMessage('Accedi a ScrollChat per mettere Mi piace.'); return; }
    const liked = likedIds.includes(postId);
    const result = liked
      ? await supabase.from('rs_scrollchat_likes').delete().eq('post_id', postId).eq('user_id', currentUser.id)
      : await supabase.from('rs_scrollchat_likes').insert({ post_id: postId, user_id: currentUser.id });
    if (result.error) { setMessage(result.error.message || 'Non riesco a registrare la reazione.'); return; }
    setLikedIds((prev) => liked ? prev.filter((id) => id !== postId) : [...prev, postId]);
    if (!liked) { const likedPost = posts.find((post) => post.id === postId); void trackRiverAiEvent({ eventType: 'like', contentId: postId, category: likedPost?.category || null }); }
    setLikeCounts((prev) => ({ ...prev, [postId]: Math.max(0, (prev[postId] || 0) + (liked ? -1 : 1)) }));
  }

  async function addComment(postId) {
    if (!currentUser) { setMessage('Accedi a ScrollChat per commentare.'); return; }
    const body = (commentDrafts[postId] || '').trim();
    if (!body) return;
    const { data, error } = await supabase.from('rs_scrollchat_comments')
      .insert({ post_id: postId, user_id: currentUser.id, body })
      .select('id,post_id,user_id,body,created_at').single();
    if (error) { setMessage(error.message || 'Commento non pubblicato.'); return; }
    setComments((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), data] }));
    const commentedPost = posts.find((post) => post.id === postId);
    void trackRiverAiEvent({ eventType: 'comment', contentId: postId, category: commentedPost?.category || null });
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  }

  async function deleteStory(story) {
    if (!currentUser || story.user_id !== currentUser.id || deletingStoryId) return;
    setDeletingStoryId(story.id);
    setMessage('');
    try {
      const { error: storageError } = await supabase.storage
        .from('scrollchat-stories').remove([story.media_path]);
      if (storageError) throw storageError;
      const { error: rowError } = await supabase.from('rs_scrollchat_stories')
        .delete().eq('id', story.id).eq('user_id', currentUser.id);
      if (rowError) {
        setMessage('File eliminato, ma non è stato possibile aggiornare la Storia. Riprova.');
        return;
      }
      setStories((previous) => previous.filter((item) => item.id !== story.id));
      setMessage('Storia eliminata.');
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile eliminare la Storia.');
    } finally {
      setDeletingStoryId(null);
    }
  }

  async function publishStory() {
    if (!selectedFile || publishing) return;
    setPublishing(true);
    setMessage('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (sessionError || !user) {
        setMessage('Accedi a ScrollChat per pubblicare.');
        return;
      }
      const extension = selectedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = user.id + '/stories/' + crypto.randomUUID() + '.' + extension;
      const { error: uploadError } = await supabase.storage.from('scrollchat-stories')
        .upload(path, selectedFile, { contentType: selectedFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('rs_scrollchat_stories').insert({
        user_id: user.id,
        media_path: path,
        media_type: selectedFile.type.startsWith('video/') ? 'video' : 'image',
        caption: caption.trim()
      });
      if (insertError) {
        await supabase.storage.from('scrollchat-stories').remove([path]);
        throw insertError;
      }
      setPreview('');
      setSelectedFile(null);
      setCaption('');
      if (fileRef.current) fileRef.current.value = '';
      setMessage('Storia pubblicata: sarà visibile per 24 ore.');
      await loadStories();
    } catch (error) {
      setMessage(error?.message || 'Pubblicazione della Storia non riuscita.');
    } finally {
      setPublishing(false);
    }
  }

  async function publishPost() {
    if (!selectedFile || publishing) return;
    setPublishing(true);
    setMessage('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (sessionError || !user) {
        setMessage('Accedi a ScrollChat per pubblicare.');
        return;
      }
      const extension = selectedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = user.id + '/' + crypto.randomUUID() + '.' + extension;
      const { error: uploadError } = await supabase.storage
        .from('scrollchat-media')
        .upload(path, selectedFile, { contentType: selectedFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('rs_scrollchat_posts').insert({
        user_id: user.id,
        media_path: path,
        media_type: selectedFile.type.startsWith('video/') ? 'video' : 'image',
        caption: caption.trim(),
        category: postCategory || null
      });
      if (insertError) {
        await supabase.storage.from('scrollchat-media').remove([path]);
        throw insertError;
      }
      setPreview('');
      setSelectedFile(null);
      setCaption('');
      setPostCategory('');
      if (fileRef.current) fileRef.current.value = '';
      setMessage('Contenuto pubblicato nel feed ScrollChat.');
      await loadFeed();
    } catch (error) {
      setMessage(error?.message || 'Pubblicazione non riuscita. Verifica la connessione e riprova.');
    } finally {
      setPublishing(false);
    }
  }

  const renderPostCard = (post) => {
    const owner = profiles[post.user_id];
    if (post.media_type === 'link') return <article key={'link-' + post.id} className="overflow-hidden rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-[#142747] to-[#10162e] p-4">
      <div className="mb-3 flex items-center justify-between gap-2"><span className="text-xs font-bold uppercase tracking-wider text-cyan-200">Link condiviso · {post.platform || 'Web'}</span><span className="text-[10px] text-slate-400">{formatDate(post.created_at)}</span></div>
      <p className="mb-3 text-sm font-semibold">{post.caption || 'Contenuto condiviso dalla community'}</p>
      <a href={post.url} target="_blank" rel="noopener noreferrer" className="block break-all rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-cyan-200 underline">{post.url}</a>
      <div className="mt-3 flex items-center justify-between"><span className="text-xs text-slate-300">{owner?.display_name || 'Membro ScrollChat'}</span><a href={post.url} target="_blank" rel="noopener noreferrer" className="rounded-full bg-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950">Apri contenuto ↗</a></div>
    </article>;
    const ownerName = owner?.display_name || 'Membro ScrollChat';
    const ownerHandle = owner?.handle ? '@' + owner.handle : 'profilo ScrollChat';
    return <article key={post.id} className="relative isolate min-h-[72vh] overflow-hidden rounded-2xl bg-black sm:min-h-[78vh]">
      {post.media_type === 'video'
        ? <video src={post.mediaUrl} controls playsInline loop onTimeUpdate={(event) => trackVideoWatch(post, event.currentTarget.currentTime)} onEnded={(event) => trackVideoWatch(post, event.currentTarget.duration)} className="absolute inset-0 h-full min-h-[72vh] w-full bg-black object-cover sm:min-h-[78vh]" />
        : <img src={post.mediaUrl} alt={post.caption || 'Contenuto ScrollChat'} loading="lazy" className="absolute inset-0 h-full min-h-[72vh] w-full bg-black object-cover sm:min-h-[78vh]" />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
      <div className="absolute right-3 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-5 text-white drop-shadow-lg">
        <button type="button" onClick={() => toggleLike(post.id)} className="flex flex-col items-center gap-1 text-2xl"><span>{likedIds.includes(post.id) ? '♥' : '♡'}</span><span className="text-xs font-bold">{likeCounts[post.id] || 0}</span></button>
        <button type="button" onClick={() => document.getElementById('scrollchat-comments-' + post.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="flex flex-col items-center gap-1 text-2xl"><span>◯</span><span className="text-xs font-bold">{(comments[post.id] || []).length}</span></button>
        <button type="button" onClick={() => sharePost(post)} className="flex flex-col items-center gap-1 text-2xl"><span>➤</span><span className="text-xs font-bold">Condividi</span></button>
        <button type="button" onClick={() => setMessage('Salvataggio ai preferiti: funzione in preparazione.')} className="text-2xl">♧</button>
      </div>
      <div className="absolute bottom-4 left-4 right-16 z-10 text-white drop-shadow-lg">
        <div className="mb-2 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-full border-2 border-fuchsia-400 bg-slate-800 font-black">S</div>
          <div className="min-w-0"><div className="truncate text-sm font-extrabold">{ownerName}</div><div className="truncate text-xs text-slate-200">{ownerHandle}</div></div>
          {currentUser && currentUser.id !== post.user_id && <button onClick={() => toggleFollow(post.user_id)} className="rounded-full border border-white/70 px-3 py-1 text-xs font-bold">{followedIds.includes(post.user_id) ? 'Seguito' : 'Segui'}</button>}
        </div>
        {post.caption && <p className="line-clamp-3 whitespace-pre-wrap text-sm">{post.caption}</p>}
        <time className="mt-1 block text-[10px] text-slate-300">{formatDate(post.created_at)}</time>
        {currentUser && currentUser.id !== post.user_id && <div className="mt-2 flex gap-3 text-xs"><button type="button" onClick={() => reportPost(post)}>Segnala</button><button type="button" onClick={() => blockProfile(post.user_id)}>Blocca</button></div>}
      </div>
      <div className="sr-only">{(comments[post.id] || []).map((comment) => <span key={comment.id}>{profiles[comment.user_id]?.display_name || 'Membro'}: {comment.body}</span>)}</div>
      <div id={'scrollchat-comments-' + post.id} className="absolute bottom-0 left-0 right-0 z-20 translate-y-full bg-[#090d18] p-3">
        <div className="flex gap-2"><input aria-label="Scrivi un commento" value={commentDrafts[post.id] || ''} onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value.slice(0,500) }))} maxLength={500} placeholder="Aggiungi un commento…" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/20 p-2 text-xs text-white" /><button onClick={() => addComment(post.id)} className="rounded-xl bg-violet-600 px-3 text-xs font-bold">Invia</button></div>
      </div>
    </article>;
  };

  const conversationRows = Object.values((directMessages || []).reduce((acc, item) => {
    const peerId = item.sender_id === currentUser?.id ? item.recipient_id : item.sender_id;
    if (!peerId) return acc;
    if (!acc[peerId] || new Date(item.created_at) > new Date(acc[peerId].created_at)) acc[peerId] = { ...item, peerId };
    return acc;
  }, {})).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .filter((item) => {
      const label = profiles[item.peerId]?.display_name || profiles[item.peerId]?.handle || '';
      return (label + ' ' + item.body).toLowerCase().includes(messageSearch.toLowerCase());
    });

  return (
    <>
      <Head>
        <title>ScrollChat by RiverSpend</title>
        <meta name="description" content="Video brevi, storie e community RiverSpend." />
        <meta name="theme-color" content="#050505" />
        <link rel="manifest" href="/manifest-scrollchat.json" />
        <link rel="icon" href="/icons/scrollchat-gold.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icons/scrollchat-gold.svg" />
      </Head>
      <style jsx global>{`
        html, body { width: 100%; max-width: 100%; margin: 0; overflow-x: hidden; background: #050505 !important; }
        body { min-width: 0; }
      `}</style>
      <main className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#050505] text-white">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#050505]/95 px-4 py-3 backdrop-blur">
          <div className="relative mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="flex min-w-[76px] items-center gap-2" aria-label="ScrollChat">
              <img src="/icons/scrollchat-gold.svg" alt="" className="h-10 w-10 rounded-xl object-contain" />
            </div>
            <div className="pointer-events-none absolute left-1/2 top-1/2 w-max -translate-x-1/2 -translate-y-1/2 text-center">
              <div className="text-xl font-black tracking-tight text-amber-300" style={{ textShadow: "0 0 14px rgba(245,190,45,.38)" }}>ScrollChat</div>
              <div className="text-[10px] font-bold uppercase tracking-[.22em] text-amber-300">YOUR SOCIAL FLOW</div>
            </div>
            <button type="button" onClick={() => setToolsMenuOpen((open) => !open)} aria-label="Apri menu ScrollChat" aria-expanded={toolsMenuOpen} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-xl text-amber-200">☰</button>
          </div>
        </header>
        {toolsMenuOpen && <div className="fixed inset-x-3 top-[68px] z-40 mx-auto max-w-3xl rounded-2xl border border-white/15 bg-[#111111] p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between"><strong className="text-sm">Menu ScrollChat</strong><button type="button" onClick={() => setToolsMenuOpen(false)} aria-label="Chiudi menu" className="rounded-full px-3 py-1 text-lg text-slate-300">×</button></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ['cerca','⌕','Esplora'],['live','●','ScrollChat Live'],['notifiche','♧','Notifiche'],['community','♡','Seguiti'],['gruppi','👥','Gruppi'],['posizione','⌖','Posizione'],['regali','🎁','Regali'],['personalizzazione','✦','Personalizzazione'],['profilo','◎','Profilo'],['spons','★','RS Spons'],['creator','✧','Creator Premium'],['enigma','◇','Enigma'],['mandala','✺','Mandala'],['relax','☾','Relax'],['topsecret','▣','Top Secret'],['sicurezza','盾','Sicurezza e privacy'],['impostazioni','⚙','Impostazioni']
            ].map(([key,icon,label]) => <button key={key} type="button" onClick={() => { setActiveSection(key); setToolsMenuOpen(false); if(key==='community') setTab('seguiti'); if(key==='spons') setShowSponsPanel(true); if(key==='live') loadLiveRooms(); if(key==='notifiche') loadNotifications(); }} className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm font-semibold"><span className="text-lg text-cyan-200">{icon}</span>{label}</button>)}
            <Link href="/app" className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-amber-200">↗ App RiverSpend</Link>
          </div>
        </div>}
        <section className="mx-auto max-w-3xl px-0 pb-28 pt-3 sm:px-4">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" className="hidden" onChange={chooseMedia} />
          <div className="mb-3 flex items-center justify-between">
            <h1 className="text-xl font-black">Per te <span className="text-cyan-300">⌄</span></h1>
            <button type="button" onClick={() => { setActiveSection('notifiche'); loadNotifications(); }} aria-label="Notifiche" className="text-2xl">♡</button>
          </div>
          <section aria-label="Condividi un link esterno" className="mb-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-3">
            <label htmlFor="scrollchat-share-link" className="mb-2 block text-sm font-extrabold">Condividi da YouTube, Facebook, TikTok, Instagram e altri siti</label>
            <div className="flex gap-2"><input id="scrollchat-share-link" type="url" inputMode="url" value={sharedLink} onChange={(event) => setSharedLink(event.target.value)} onPaste={() => setMessage('Link incollato: premi Condividi per pubblicarlo.')} placeholder="Incolla qui il link copiato…" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-slate-400" /><button type="button" disabled={sharingLink || !sharedLink.trim()} onClick={publishSharedLink} className="shrink-0 rounded-xl bg-cyan-400 px-4 py-3 text-xs font-extrabold text-slate-950 disabled:opacity-40">{sharingLink ? 'Condivido…' : 'Condividi'}</button></div>
            <p className="mt-2 text-[11px] leading-5 text-slate-400">Apri il contenuto sull'altra piattaforma, scegli “Copia link”, torna qui e incollalo. La riproduzione dipende dalle autorizzazioni della piattaforma originale.</p>
          </section>
          <section aria-label="Storie ScrollChat" className="-mx-4 mb-4 flex gap-4 overflow-x-auto px-4 pb-2">
            <button type="button" onClick={() => { setTab('storie'); fileRef.current?.click(); }} className="flex w-20 shrink-0 flex-col items-center gap-2">
              <span className="grid h-16 w-16 place-items-center rounded-full border-2 border-cyan-300 bg-slate-800 text-3xl">＋</span><span className="text-xs">La tua storia</span>
            </button>
            {stories.map((story) => <button key={story.id} type="button" onClick={() => setTab('storie')} className="flex w-20 shrink-0 flex-col items-center gap-2">
              <span className="h-16 w-16 overflow-hidden rounded-full border-[3px] border-fuchsia-500 p-1"><img src={story.mediaUrl} alt="" className="h-full w-full rounded-full object-cover" /></span><span className="w-full truncate text-center text-xs">{profiles[story.user_id]?.handle || 'Membro'}</span>
            </button>)}
          </section>
          {currentUser && <section className="mt-5 rounded-2xl border border-white/10 bg-white/[.04] p-4">
            <h2 className="text-sm font-extrabold">Il tuo profilo ScrollChat</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input aria-label="Nome pubblico" value={profile.display_name} onChange={(e) => setProfile((p) => ({ ...p, display_name: e.target.value.slice(0,40) }))} placeholder="Nome pubblico" maxLength={40} className="rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
              <input aria-label="Nome utente" value={profile.handle} onChange={(e) => setProfile((p) => ({ ...p, handle: e.target.value.replace(/[^a-zA-Z0-9_]/g,'').slice(0,24) }))} placeholder="nome_utente (3-24)" maxLength={24} className="rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
            </div>
            <textarea aria-label="Biografia" value={profile.bio} onChange={(e) => setProfile((p) => ({ ...p, bio: e.target.value.slice(0,160) }))} maxLength={160} rows={2} placeholder="Una breve descrizione..." className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
            <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-slate-400">La tua scheda è pubblica</span><button onClick={saveProfile} disabled={savingProfile || !profile.handle.trim() || !profile.display_name.trim()} className="rounded-full bg-violet-600 px-4 py-2 text-xs font-bold disabled:opacity-50">{savingProfile ? 'Salvo…' : 'Salva profilo'}</button></div>
            <button type="button" onClick={() => setShowSponsPanel((open) => !open)} aria-expanded={showSponsPanel} className="mt-4 w-full rounded-xl border border-amber-300/40 bg-gradient-to-r from-amber-500/15 to-violet-500/15 px-4 py-3 text-left">
              <span className="block text-sm font-extrabold text-amber-200">★ Diventa Influencer · RS Spons</span>
              <span className="mt-1 block text-xs text-slate-300">Promuovi i tuoi contenuti e raggiungi più persone.</span>
            </button>
            {showSponsPanel && <div className="mt-3 rounded-xl border border-amber-300/20 bg-black/20 p-4">
              <h3 className="font-bold text-amber-100">La tua promozione, con RS Spons</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">Prepara la tua prima bozza di promozione: scegli un tuo contenuto, il budget e la durata.</p>
              <div className="mt-3 space-y-3">
                <label className="block text-xs font-semibold text-slate-300">Contenuto da promuovere
                  <select value={sponsPostId} onChange={(event) => { setSponsPostId(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                    <option value="">Seleziona un tuo post</option>
                    {posts.filter((post) => post.user_id === currentUser.id).map((post) => <option key={post.id} value={post.id}>{post.caption?.trim() || (post.media_type === 'video' ? 'Video senza didascalia' : 'Foto senza didascalia')}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-semibold text-slate-300">Budget
                    <select value={sponsBudget} onChange={(event) => { setSponsBudget(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                      <option value="5">5 €</option><option value="15">15 €</option><option value="30">30 €</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-300">Durata
                    <select value={sponsDays} onChange={(event) => { setSponsDays(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                      <option value="1">1 giorno</option><option value="3">3 giorni</option><option value="7">7 giorni</option>
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-semibold text-slate-300">Pubblico
                  <select value={sponsAudience} onChange={(event) => { setSponsAudience(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                    <option value="automatico">Consigliato da River AI (automatico)</option>
                    <option value="moda">Moda e lifestyle</option>
                    <option value="tecnologia">Tecnologia e innovazione</option>
                    <option value="gaming">Gaming e intrattenimento</option>
                    <option value="sport">Sport e benessere</option>
                    <option value="arte">Arte e creatività</option>
                    <option value="food">Cucina e food</option>
                    <option value="viaggi">Viaggi e tempo libero</option>
                  </select>
                </label>
                <button type="button" disabled={!selectedSponsPost} onClick={() => setSponsDraftReady(true)} className="w-full rounded-full bg-amber-400 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-40">Prepara bozza RS Spons</button>
                {sponsDraftReady && selectedSponsPost && <div role="status" className="space-y-2 rounded-xl border border-amber-300/20 bg-amber-400/10 p-3 text-sm text-amber-100">
                  <div className="font-extrabold">Riepilogo della bozza</div>
                  {selectedSponsPost.media_type === 'video'
                    ? <video src={selectedSponsPost.mediaUrl} controls playsInline preload="metadata" aria-label="Anteprima del video da promuovere" className="max-h-56 w-full rounded-xl bg-black object-contain" />
                    : <img src={selectedSponsPost.mediaUrl} alt="Anteprima della foto da promuovere" loading="lazy" className="max-h-56 w-full rounded-xl bg-black object-contain" />}
                  <p><strong>Contenuto:</strong> {selectedSponsPost.media_type === 'video' ? 'Video' : 'Foto'} · {selectedSponsPost.caption?.trim() || 'Senza didascalia'}</p>
                  <p><strong>Budget:</strong> {Number(sponsBudget).toFixed(2).replace('.', ',')} €</p>
                  <p><strong>Durata:</strong> {sponsDays} {sponsDays === '1' ? 'giorno' : 'giorni'}</p>
                  <p><strong>Pubblico:</strong> {SPONS_AUDIENCE_LABELS[sponsAudience] || SPONS_AUDIENCE_LABELS.automatico}</p>
                  <p className="text-xs text-amber-200">Bozza non inviata: nessun pagamento effettuato e nessuna campagna pubblicata.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setSponsDraftReady(false)} className="rounded-full border border-amber-200/30 px-3 py-2 text-xs font-bold text-amber-100">Modifica bozza</button>
                    <button type="button" onClick={() => { setSponsDraftReady(false); setSponsPostId(''); setSponsBudget('5'); setSponsDays('3'); setSponsAudience('automatico'); }} className="rounded-full border border-amber-200/30 px-3 py-2 text-xs font-bold text-amber-100">Annulla bozza</button>
                  </div>
                </div>}
              </div>
              <p className="mt-3 rounded-lg bg-white/5 p-3 text-xs text-slate-300">Anteprima non vincolante. Pagamenti, campagne e distribuzione pubblicitaria non sono ancora attivi. Nessun addebito viene effettuato.</p>
            </div>}
          </section>}
          <div aria-label="Sezioni ScrollChat" className="sr-only" />
          {activeSection === 'creator' && <section className="mt-4 space-y-4 rounded-2xl border border-fuchsia-300/25 bg-gradient-to-br from-fuchsia-950/60 via-[#111111] to-cyan-950/50 p-4">
            <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-black uppercase tracking-[.2em] text-fuchsia-200">ScrollChat Premium</p><h2 className="mt-1 text-2xl font-black">✦ Creator Studio</h2><p className="mt-1 text-sm text-slate-300">Più strumenti per creare contenuti originali e professionali.</p></div><span className="rounded-full border border-amber-200/30 bg-amber-300/10 px-3 py-1 text-xs font-extrabold text-amber-100">A pagamento</span></div>
            <div className="grid grid-cols-2 gap-3">
              {[
                ['🎬','Creator Studio','Editor avanzato per Reels e video'],
                ['📸','Photo Lab','Ritocco, filtri, effetti e sfondi'],
                ['🧑‍🎨','Avatar Studio','Crea e personalizza il tuo avatar'],
                ['✨','Emoji Maker','Disegna emoji personalizzate'],
                ['🎁','GIF & Stickers','Adesivi animati e pacchetti regalo'],
                ['🎵','Music & Effects','Audio ed effetti per i contenuti'],
                ['🪄','Templates','Modelli professionali per post e storie'],
                ['🤖','AI Creator','Assistenza intelligente alla creazione'],
                ['🗂️','Creator Library','Archivio delle tue creazioni']
              ].map(([icon,title,description]) => <article key={title} className="rounded-xl border border-white/10 bg-black/25 p-3"><div className="flex items-center justify-between"><span className="text-2xl">{icon}</span><span className="rounded-full bg-fuchsia-300/10 px-2 py-1 text-[9px] font-bold text-fuchsia-100">PREMIUM</span></div><h3 className="mt-2 text-sm font-extrabold">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-300">{description}</p></article>)}
            </div>
            <div className="rounded-xl border border-amber-200/20 bg-amber-300/10 p-3"><h3 className="font-extrabold text-amber-100">Sblocca Creator Premium</h3><p className="mt-1 text-sm leading-5 text-slate-200">Le funzioni social di base restano gratuite. Creator sarà un abbonamento separato: chi riceve i tuoi contenuti potrà guardarli gratuitamente, anche senza Premium.</p><p className="mt-2 text-xs text-amber-100/80">Accesso e pagamenti Premium non sono ancora attivi: nessun addebito viene effettuato.</p></div>
          </section>}
          {['enigma','mandala','relax','topsecret'].includes(activeSection) && <section className="mt-4 rounded-2xl border border-violet-300/20 bg-white/[.04] p-4"><p className="text-xs font-bold uppercase tracking-widest text-violet-200">Spazio personale ScrollChat</p><h2 className="mt-1 text-xl font-black">{({enigma:'◇ Enigma',mandala:'✺ Mandala',relax:'☾ Relax',topsecret:'▣ Area Top Secret'})[activeSection]}</h2><p className="mt-2 text-sm leading-6 text-slate-300">{({enigma:'Giochi di logica, enigmi e sfide da condividere.',mandala:'Disegni, colori e attività creative e rilassanti.',relax:'Uno spazio con contenuti per rilassarsi e ritrovare calma.',topsecret:'Area riservata con accesso protetto e impostazioni di privacy avanzate.'})[activeSection]}</p><span className="mt-3 inline-flex rounded-full border border-violet-200/20 px-3 py-1 text-[11px] font-bold text-violet-100">Sezione inserita · contenuti e accessi da completare</span></section>}
          {activeSection === 'live' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><div className="flex items-center justify-between gap-2"><div><h2 className="font-extrabold">🎥 RS Live</h2><p className="mt-1 text-xs text-slate-400">Prepara e gestisci le tue sale</p></div><button type="button" onClick={loadLiveRooms} className="rounded-full border border-white/15 px-3 py-2 text-xs font-bold">Aggiorna</button></div><div className="mt-4 rounded-xl border border-cyan-300/15 bg-black/20 p-3"><label className="text-xs font-bold text-cyan-100">Titolo della sala</label><input value={liveTitle} onChange={(event) => setLiveTitle(event.target.value.slice(0,80))} maxLength={80} placeholder="Es. Benvenuti nella mia diretta" className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 p-3 text-sm text-white"/><label className="mt-3 block text-xs font-bold text-cyan-100">Descrizione (facoltativa)</label><textarea value={liveDescription} onChange={(event) => setLiveDescription(event.target.value.slice(0,300))} maxLength={300} rows={2} placeholder="Di cosa parlerai?" className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 p-3 text-sm text-white"/><button type="button" disabled={savingLiveRoom || liveTitle.trim().length < 3} onClick={prepareLiveRoom} className="mt-3 w-full rounded-full bg-cyan-500 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-40">{savingLiveRoom ? 'Preparo…' : 'Prepara sala Live'}</button><p className="mt-2 text-[11px] leading-5 text-amber-200">Nota: questa fase crea la sala e la rende visibile. Audio/video in diretta e spettatori saranno attivati con il server di trasmissione.</p></div><div className="mt-4 space-y-2"><h3 className="text-sm font-bold">Sale recenti</h3>{liveRooms.length ? liveRooms.map((room) => <article key={room.id} className="rounded-xl border border-white/10 bg-black/20 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-bold">{room.title}</p>{room.description && <p className="mt-1 text-xs text-slate-300">{room.description}</p>}<p className="mt-2 text-[11px] text-slate-400">{formatDate(room.created_at)} · {room.status === 'live' ? 'Diretta in corso' : room.status === 'scheduled' ? 'Sala preparata' : 'Sala chiusa'}</p></div><span className="shrink-0 rounded-full border border-white/15 px-2 py-1 text-[10px]">{room.status === 'live' ? 'LIVE' : room.status === 'scheduled' ? 'PREPARATA' : 'CHIUSA'}</span></div>{currentUser?.id === room.host_id && room.status !== 'closed' && <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setSelectedLiveRoom({ ...room, role: 'host' })} className="rounded-full bg-cyan-500 px-3 py-2 text-xs font-extrabold text-slate-950">Avvia diretta</button><button type="button" onClick={() => closeLiveRoom(room)} className="rounded-full border border-rose-300/30 px-3 py-2 text-xs font-bold text-rose-200">Chiudi sala</button></div>}{currentUser?.id !== room.host_id && room.status === 'live' && currentUser?.id !== room.host_id && <button type="button" onClick={() => setSelectedLiveRoom({ ...room, role: 'viewer' })} className="mt-3 rounded-full border border-cyan-300/30 px-3 py-2 text-xs font-bold text-cyan-100">Entra nella sala</button>}{selectedLiveRoom?.id === room.id && <ScrollChatLiveStudio roomId={room.id} role={selectedLiveRoom.role} onClose={() => { setSelectedLiveRoom(null); loadLiveRooms(); }} />}</article>) : <p className="text-sm text-slate-400">Ancora nessuna sala. Puoi preparare la prima.</p>}</div></section>}
          {activeSection === 'gruppi' && <section ref={groupSectionRef} id="scrollchat-groups" className="mt-4 scroll-mt-24 space-y-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4">
            <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-200">ScrollChat Community</p><h2 className="mt-1 text-xl font-black">👥 I tuoi gruppi</h2></div><button type="button" onClick={() => loadGroups()} className="rounded-full border border-white/15 px-3 py-2 text-xs font-bold">Aggiorna</button></div>
            {!currentUser ? <p className="rounded-xl bg-black/20 p-3 text-sm text-amber-100">Accedi a ScrollChat per creare e usare i gruppi.</p> : <>
              <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                <h3 className="font-bold">Crea un nuovo gruppo</h3>
                <input value={groupName} onChange={(event) => setGroupName(event.target.value.slice(0,80))} maxLength={80} placeholder="Nome del gruppo" className="mt-3 w-full rounded-xl border border-white/15 bg-slate-950/70 p-3 text-sm text-white" />
                <div className="mt-2 flex gap-2"><input value={groupSearch} onChange={(event) => setGroupSearch(event.target.value.slice(0,60))} placeholder="Cerca persone per nome" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/70 p-3 text-sm text-white" /><button type="button" onClick={searchGroupPeople} className="rounded-xl bg-cyan-700 px-4 text-sm font-bold">Cerca</button></div>
                {groupPeople.length>0 && <div className="mt-2 space-y-1">{groupPeople.map((person)=><label key={person.id} className="flex items-center gap-2 rounded-lg bg-white/5 p-2 text-sm"><input type="checkbox" checked={selectedGroupPeople.includes(person.id)} onChange={(event)=>setSelectedGroupPeople((prev)=>event.target.checked?[...prev,person.id]:prev.filter((id)=>id!==person.id))} /><span>{person.display_name || 'Membro'}</span></label>)}</div>}
                <p className="mt-2 text-xs text-slate-400">Seleziona da 1 a 49 persone oltre a te. Massimo 50 partecipanti.</p>
                <button type="button" disabled={creatingGroup || !groupName.trim() || !selectedGroupPeople.length} onClick={createGroup} className="mt-3 w-full rounded-full bg-cyan-600 px-4 py-3 text-sm font-extrabold disabled:opacity-40">{creatingGroup ? 'Creazione…' : 'Crea gruppo'}</button>
              </div>
              <div className="space-y-2"><h3 className="text-sm font-bold">Gruppi a cui partecipi</h3>
                {loadingGroups ? <p className="text-sm text-slate-400">Caricamento gruppi…</p> : groups.length ? groups.map((group)=><button type="button" key={group.id} onClick={()=>setActiveGroupId(group.id)} className={`w-full rounded-xl border p-3 text-left ${activeGroupId===group.id?'border-cyan-300/60 bg-cyan-300/10':'border-white/10 bg-black/20'}`}><span className="block font-bold">{group.group_name}</span><span className="text-xs text-slate-400">{group.my_role==='owner'?'Creatore':group.my_role==='admin'?'Amministratore':'Partecipante'}</span></button>) : <p className="rounded-xl bg-black/20 p-3 text-sm text-slate-400">Non partecipi ancora a gruppi. Crea il primo qui sopra.</p>}
              </div>
              {activeGroupId && <div className="rounded-xl border border-cyan-300/20 bg-black/20 p-3">
                <div className="flex items-center justify-between gap-2"><h3 className="font-bold">{groups.find((item)=>item.id===activeGroupId)?.group_name || 'Chat di gruppo'}</h3><button type="button" onClick={()=>loadGroupDetails(activeGroupId)} className="text-xs font-bold text-cyan-200">Aggiorna chat</button></div>
                <div className="mt-3 flex flex-wrap gap-2">{groupMembers.map((member)=><span key={member.user_id} className="rounded-full bg-white/10 px-2 py-1 text-xs">{member.display_name}{member.member_role==='owner'?' · Creatore':member.member_role==='admin'?' · Admin':''}</span>)}</div>
                {['owner','admin'].includes(groups.find((item)=>item.id===activeGroupId)?.my_role) && <div className="mt-3 border-t border-white/10 pt-3"><p className="text-xs font-bold">Aggiungi partecipanti</p><div className="mt-2 flex gap-2"><input value={groupSearch} onChange={(event)=>setGroupSearch(event.target.value.slice(0,60))} placeholder="Nome della persona" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/70 p-2 text-sm text-white"/><button type="button" onClick={searchGroupPeople} className="rounded-xl bg-cyan-700 px-3 text-xs font-bold">Cerca</button></div>{groupPeople.map((person)=><label key={person.id} className="mt-1 flex items-center gap-2 rounded-lg bg-white/5 p-2 text-sm"><input type="checkbox" checked={selectedGroupPeople.includes(person.id)} onChange={(event)=>setSelectedGroupPeople((prev)=>event.target.checked?[...prev,person.id]:prev.filter((id)=>id!==person.id))}/>{person.display_name || 'Membro'}</label>)}{selectedGroupPeople.length>0 && <button type="button" onClick={addSelectedGroupMembers} className="mt-2 rounded-full bg-cyan-700 px-3 py-2 text-xs font-bold">Aggiungi selezionati</button>}</div>}
                <div className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-950/50 p-2">{groupMessages.length ? groupMessages.map((item)=><article key={item.id} className={`max-w-[90%] rounded-xl p-3 text-sm ${item.sender_id===currentUser.id?'ml-auto bg-cyan-900/70':'bg-white/10'}`}><p className="mb-1 text-[10px] text-cyan-200">{groupMembers.find((member)=>member.user_id===item.sender_id)?.display_name || (item.sender_id===currentUser.id?'Tu':'Membro')} · {formatDate(item.created_at)}</p><p className="whitespace-pre-wrap break-words">{item.body}</p></article>) : <p className="p-3 text-center text-xs text-slate-400">Nessun messaggio. Scrivi il primo!</p>}</div>
                <div className="mt-2 flex gap-2"><input value={groupMessageText} onChange={(event)=>setGroupMessageText(event.target.value.slice(0,2000))} onKeyDown={(event)=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendGroupMessage();}}} placeholder="Scrivi al gruppo…" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/70 p-3 text-sm text-white"/><button type="button" disabled={sendingGroupMessage||!groupMessageText.trim()} onClick={sendGroupMessage} className="rounded-xl bg-violet-600 px-4 text-sm font-bold disabled:opacity-40">{sendingGroupMessage?'…':'Invia'}</button></div>
                {groups.find((item)=>item.id===activeGroupId)?.my_role!=='owner' && <button type="button" onClick={leaveGroup} className="mt-3 text-xs font-bold text-rose-200">Abbandona gruppo</button>}
              </div>}
            </>}
          </section>}
          {['posizione','regali','personalizzazione'].includes(activeSection) && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><h2 className="text-xl font-black">{({posizione:'⌖ Posizione',regali:'🎁 Regali',personalizzazione:'✦ Personalizzazione'})[activeSection]}</h2><p className="mt-2 text-sm text-slate-300">Questa sezione sarà attivata dopo il completamento e il collaudo dei gruppi.</p></section>}
          {activeSection === 'notifiche' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><div className="flex items-center justify-between"><h2 className="font-extrabold">Centro notifiche</h2><button type="button" onClick={loadNotifications} className="rounded-full border border-white/15 px-3 py-2 text-xs font-bold">Aggiorna</button></div><div className="mt-3 space-y-2">{notifications.length ? notifications.map((item) => <article key={item.id} className="rounded-xl bg-black/20 p-3"><p className="text-sm font-bold">{item.kind === 'like' ? '❤️ Nuovo Mi piace' : item.kind === 'follow' ? '👥 Nuovo follower' : item.kind === 'comment' ? '💬 Nuovo commento' : 'Attività ScrollChat'}</p><p className="mt-1 text-xs text-slate-400">{formatDate(item.created_at)}</p></article>) : <p className="text-sm text-slate-400">Nessuna notifica ancora. Premi Aggiorna per controllare.</p>}</div></section>}
          {activeSection === 'messaggi' && <section className="mt-2 min-h-[72vh] overflow-hidden rounded-2xl border border-amber-300/20 bg-[#090909]">
            <div className="border-b border-amber-300/15 px-4 pb-4 pt-5">
              <div className="flex items-center justify-between gap-3">
                <div><p className="text-[10px] font-bold uppercase tracking-[.24em] text-amber-300">YOUR SOCIAL FLOW</p><h2 className="mt-1 text-2xl font-black text-amber-300">Messaggi</h2></div>
                <div className="flex gap-2">
                  <button type="button" onClick={loadDirectMessages} aria-label="Aggiorna messaggi" className="grid h-10 w-10 place-items-center rounded-full border border-amber-300/25 text-amber-200">↻</button>
                  <button type="button" onClick={() => setShowNewMessage((open) => !open)} className="rounded-full bg-gradient-to-r from-amber-200 to-yellow-500 px-4 py-2 text-xs font-extrabold text-black">＋ Nuovo</button>
                </div>
              </div>
              <input value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} placeholder="Cerca nelle conversazioni…" className="mt-4 w-full rounded-full border border-white/10 bg-white/[.06] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-amber-300/50" />
              <button type="button" onClick={() => { setActiveSection('gruppi'); setToolsMenuOpen(false); }} className="mt-3 w-full rounded-xl border border-amber-300/20 bg-white/[.03] px-3 py-3 text-left text-sm font-bold text-amber-100">♧  Chat di gruppo <span className="float-right text-amber-300">Apri →</span></button>
            </div>
            {showNewMessage && <div className="border-b border-amber-300/15 bg-white/[.03] p-4">
              <div className="mb-3 flex items-center justify-between"><h3 className="font-bold text-amber-100">Nuovo messaggio</h3><button type="button" onClick={() => setShowNewMessage(false)} className="text-xl text-zinc-400" aria-label="Chiudi">×</button></div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300" htmlFor="scrollchat-recipient">A</label>
              <input id="scrollchat-recipient" value={messageRecipient} onChange={(event) => setMessageRecipient(event.target.value.slice(0,25))} placeholder="Cerca nome utente" className="w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white" />
              <textarea value={messageText} onChange={(event) => setMessageText(event.target.value.slice(0,2000))} rows={3} maxLength={2000} placeholder="Scrivi un messaggio…" className="mt-2 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white" />
              <button type="button" disabled={sendingDirectMessage || !messageRecipient.trim() || !messageText.trim()} onClick={async () => { await sendDirectMessage(); }} className="mt-2 w-full rounded-full bg-gradient-to-r from-amber-200 to-yellow-500 px-4 py-3 text-sm font-extrabold text-black disabled:opacity-40">{sendingDirectMessage ? 'Invio…' : 'Invia messaggio'}</button>
            </div>}
            {activeConversationPeerId ? <div className="flex min-h-[58vh] flex-col">
              <div className="flex items-center gap-3 border-b border-cyan-300/15 px-4 py-3">
                <button type="button" onClick={() => { setActiveConversationPeerId(''); setThreadMessages([]); loadDirectMessages(); }} aria-label="Torna ai messaggi" className="rounded-full border border-cyan-300/30 px-3 py-2 text-sm text-cyan-200">←</button>
                <div className="min-w-0"><h3 className="truncate font-bold text-white">{profiles[activeConversationPeerId]?.display_name || (profiles[activeConversationPeerId]?.handle ? '@' + profiles[activeConversationPeerId].handle : 'Utente ScrollChat')}</h3><p className="text-[10px] text-cyan-200">Conversazione privata</p></div>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
                {loadingThread && !threadMessages.length ? <p className="py-8 text-center text-sm text-zinc-400">Caricamento conversazione…</p> : threadMessages.length ? threadMessages.map((item) => <article key={item.id} className={`max-w-[86%] rounded-2xl border px-3 py-2 ${item.sender_id === currentUser?.id ? 'ml-auto border-amber-300/25 bg-amber-300/10' : 'border-cyan-300/20 bg-cyan-300/[.07]'}`}><p className="whitespace-pre-wrap break-words text-sm text-white">{item.body}</p><time className="mt-1 block text-right text-[10px] text-zinc-500">{formatDate(item.created_at)}</time></article>) : <p className="py-10 text-center text-sm text-zinc-400">Nessun messaggio in questa conversazione.</p>}
                <div ref={threadEndRef} />
              </div>
              <div className="flex gap-2 border-t border-cyan-300/15 p-3"><textarea value={threadDraft} onChange={(event) => setThreadDraft(event.target.value.slice(0,2000))} rows={2} maxLength={2000} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendThreadMessage(); } }} placeholder="Scrivi un messaggio…" className="min-w-0 flex-1 resize-none rounded-xl border border-cyan-300/25 bg-black px-3 py-2 text-sm text-white outline-none focus:border-cyan-300/60"/><button type="button" disabled={sendingThreadMessage || !threadDraft.trim()} onClick={sendThreadMessage} className="rounded-xl border border-cyan-300/40 bg-amber-300 px-4 text-sm font-extrabold text-black disabled:opacity-40">{sendingThreadMessage ? '…' : 'Invia'}</button></div>
            </div> : <div className="divide-y divide-white/[.07]">
              {conversationRows.length ? conversationRows.map((item) => {
                const person = profiles[item.peerId] || {};
                const label = person.display_name || (person.handle ? '@' + person.handle : 'Utente ScrollChat');
                return <button type="button" key={item.peerId} onClick={() => { setActiveConversationPeerId(item.peerId); setThreadMessages([]); }} className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-cyan-300/[.05] focus-visible:outline focus-visible:outline-1 focus-visible:outline-cyan-300">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-amber-300/35 bg-gradient-to-br from-amber-300/20 to-black text-lg font-black text-amber-200">{label.slice(0,1).toUpperCase()}</div>
                  <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><h3 className="truncate text-sm font-bold text-white">{label}</h3><time className="shrink-0 text-[10px] text-zinc-500">{formatDate(item.created_at)}</time></div><p className="mt-1 truncate text-xs text-zinc-400">{item.sender_id === currentUser?.id ? 'Tu: ' : ''}{item.body}</p></div>
                </button>;
              }) : <div className="px-5 py-14 text-center"><div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-amber-300/25 text-3xl text-amber-300">✉</div><h3 className="mt-4 text-lg font-extrabold text-white">I tuoi messaggi</h3><p className="mt-2 text-sm leading-6 text-zinc-400">Le conversazioni appariranno qui. Inizia con un nuovo messaggio o crea una chat di gruppo.</p><button type="button" onClick={() => setShowNewMessage(true)} className="mt-4 rounded-full bg-gradient-to-r from-amber-200 to-yellow-500 px-5 py-3 text-sm font-extrabold text-black">＋ Nuovo messaggio</button></div>}
            </div>}
          </section>}
          {activeSection === 'personalizzazione' && <section className="mt-4 rounded-2xl border border-amber-300/25 bg-gradient-to-br from-amber-400/[.08] to-white/[.02] p-4">
            <h2 className="text-lg font-extrabold text-amber-100">✦ RiverAI Personalization</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-300">Con il tuo consenso, RiverAI usa i segnali dei servizi RiverSpend collegati (ScrollChat, RiverSpendShop e RS Spons) per coordinare i suggerimenti. Puoi disattivare la personalizzazione in qualsiasi momento. Nessun tracciamento delle tue attività su altre app.</p>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3"><div><div className="text-sm font-bold text-white">Personalizzazione</div><div className="text-xs text-zinc-400">Disattivata finché non la attivi</div></div><button type="button" disabled={riverAiPreferencesSaving || riverAiPreferencesLoading || !currentUser} onClick={() => saveRiverAiPreferences({ enabled: !riverAiEnabled })} className={`rounded-full px-4 py-2 text-xs font-extrabold ${riverAiEnabled ? 'bg-amber-300 text-black' : 'border border-white/20 text-white'} disabled:opacity-40`}>{riverAiPreferencesSaving ? 'Salvo…' : riverAiEnabled ? 'Attiva' : 'Disattivata'}</button></div>
            <label className="mt-4 block text-xs font-bold text-zinc-300">Come vuoi scoprire i contenuti?</label><select value={riverAiMode} disabled={!riverAiEnabled || riverAiPreferencesSaving} onChange={(event) => saveRiverAiPreferences({ diversityMode: event.target.value })} className="mt-2 w-full rounded-xl border border-white/15 bg-zinc-950 p-3 text-sm text-white"><option value="balanced">Equilibrata · interessi e novità</option><option value="explore">Esplora · più argomenti nuovi</option><option value="focused">Mirata · più contenuti affini</option></select>
            <label className="mt-4 block text-xs font-bold text-zinc-300">Categorie da nascondere</label><div className="mt-2 flex flex-wrap gap-2">{['moda','tecnologia','gaming','sport','arte','food','viaggi','casa','motori','libri'].map((category) => { const selected = riverAiMutedCategories.includes(category); return <button key={category} type="button" disabled={!riverAiEnabled || riverAiPreferencesSaving} onClick={() => saveRiverAiPreferences({ mutedCategories: selected ? riverAiMutedCategories.filter((item) => item !== category) : [...riverAiMutedCategories, category] })} className={`rounded-full border px-3 py-2 text-xs font-semibold ${selected ? 'border-amber-300 bg-amber-300 text-black' : 'border-white/15 text-zinc-200'} disabled:opacity-40`}>{category}</button>; })}</div>
            <p className="mt-4 text-xs leading-5 text-zinc-400">Puoi spegnerla quando vuoi. Se è spenta, il feed usa l'ordine normale. Le preferenze RiverAI sono condivise tra i servizi RiverSpend che supportano la personalizzazione.</p>
            {!currentUser && <p className="mt-3 text-xs text-amber-200">Accedi per salvare le tue preferenze.</p>}
          </section>}
          {activeSection === 'cerca' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><h2 className="font-bold">Cerca nella community</h2><input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Cerca persone, profili o didascalie…" className="mt-3 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" /><p className="mt-2 text-xs text-slate-400">I risultati filtrano i contenuti già caricati nel feed.</p></section>}
          {['sicurezza','impostazioni'].includes(activeSection) && <section className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-400/[.06] p-4"><h2 className="font-extrabold text-amber-100">{{messaggi:'Messaggi privati',live:'Streaming Live',notifiche:'Centro notifiche',sicurezza:'Privacy e sicurezza',impostazioni:'Impostazioni account'}[activeSection]}</h2><p className="mt-2 text-sm leading-6 text-slate-200">{{messaggi:'La sezione è prevista per chat private, gruppi, invio di foto e gestione delle conversazioni. Il servizio messaggi deve ancora essere collegato al database.',live:'Qui troverai avvio diretta, elenco Live, spettatori, chat e moderazione. Per trasmettere davvero serve collegare un servizio streaming: non è ancora attivo.',notifiche:'Qui compariranno nuovi follower, Mi piace, commenti, menzioni e inviti alle dirette. Il centro notifiche deve ancora essere collegato.',sicurezza:'Qui saranno disponibili blocco utenti, segnalazioni, privacy del profilo e controllo dei contenuti. Le relative funzioni server devono ancora essere attivate.',impostazioni:'Qui saranno disponibili preferenze, sessioni, account e gestione della privacy. Le impostazioni avanzate sono ancora da collegare.'}[activeSection]}</p><span className="mt-3 inline-flex rounded-full border border-amber-200/20 px-3 py-1 text-[11px] font-bold text-amber-100">Sezione inserita · collegamento tecnico in lavorazione</span></section>}
          <nav aria-label="Navigazione ScrollChat" className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-black/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur">
            <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1">
              {[
                ['per-te','⌂','Home'],['seguiti','♡','Seguiti'],['crea','＋','Crea'],['storie','◉','Storie'],['messaggi','✉','Chat']
              ].map(([key,icon,label]) => <button key={key} type="button" onClick={() => { if(key==='crea'){ fileRef.current?.click(); return; } if(key==='messaggi'){ setActiveSection('messaggi'); loadDirectMessages(); return; } setActiveSection('feed'); setTab(key); }} className={`flex min-h-12 flex-col items-center justify-center rounded-xl text-[10px] font-bold ${(key==='messaggi'?activeSection==='messaggi':key==='crea'?false:tab===key)?'text-amber-300':'text-zinc-400'}`}><span className="text-xl leading-5">{icon}</span><span>{label}</span></button>)}
            </div>
          </nav>
          {preview && <section className="mt-5 rounded-2xl border border-violet-300/30 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-sm">Anteprima contenuto</strong><button onClick={() => { URL.revokeObjectURL(preview); setPreview(''); setSelectedFile(null); setCaption(''); if(fileRef.current) fileRef.current.value=''; }} className="text-sm text-rose-200">Rimuovi</button></div>
            {selectedFile?.type.startsWith('video/') ? <video src={preview} controls playsInline className="max-h-[55vh] w-full rounded-xl bg-black" /> : <img src={preview} alt="Anteprima del contenuto" className="max-h-[55vh] w-full rounded-xl object-contain" />}
            <label className="mt-3 block text-sm font-semibold" htmlFor="scrollchat-caption">Didascalia</label>
            <label className="mt-3 block text-xs font-bold text-zinc-300" htmlFor="scrollchat-category">Categoria del contenuto</label><select id="scrollchat-category" value={postCategory} onChange={(event) => setPostCategory(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-black/80 p-3 text-sm text-white"><option value="">Nessuna categoria</option><option value="moda">Moda e lifestyle</option><option value="tecnologia">Tecnologia</option><option value="gaming">Gaming</option><option value="sport">Sport</option><option value="arte">Arte e creatività</option><option value="food">Cucina e food</option><option value="viaggi">Viaggi</option></select>
            <textarea id="scrollchat-caption" value={caption} onChange={(event) => setCaption(event.target.value.slice(0,500))} maxLength={500} rows={3} placeholder="Scrivi qualcosa..." className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white placeholder:text-slate-400" />
            <p className="mt-1 text-right text-xs text-slate-400">{caption.length}/500 · Foto max 15 MB · Video max 100 MB</p>
            <button disabled={publishing} onClick={tab === 'storie' ? publishStory : publishPost} className="mt-3 w-full rounded-full bg-violet-500 px-5 py-3 text-sm font-extrabold disabled:opacity-50">{publishing ? 'Pubblicazione…' : tab === 'storie' ? 'Pubblica la Storia' : 'Pubblica nel feed'}</button>
          </section>}
          {message && <p role="status" className="mt-4 rounded-xl border border-white/10 bg-white/10 p-3 text-sm text-cyan-100">{message}</p>}
          {tab === 'seguiti' ? <section className="mt-5 space-y-4">
            {visiblePosts.map((post) => renderPostCard(post))}
            {visiblePosts.length === 0 && <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center"><div className="text-4xl">👥</div><h2 className="mt-3 text-xl font-extrabold">Il tuo feed Seguiti</h2><p className="mt-2 text-sm text-slate-300">Segui i profili dalla sezione Per te per vedere qui i loro contenuti.</p></div>}
          </section> : tab === 'storie' ? <section className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Storie della community</h2>
              <span className="text-xs text-cyan-200">Scadono dopo 24 ore</span>
            </div>
            {stories.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {stories.map((story) => <article key={story.id} className="overflow-hidden rounded-2xl border border-violet-300/20 bg-white/5">
                <div className="border-b border-white/10 px-3 py-2">
                  <div className="truncate text-sm font-bold">{profiles[story.user_id]?.display_name || 'Membro ScrollChat'}</div>
                  <div className="truncate text-xs text-slate-400">{profiles[story.user_id]?.handle ? '@' + profiles[story.user_id].handle : 'profilo non configurato'}</div>
                </div>
                {story.media_type === 'video'
                  ? <video src={story.mediaUrl} controls playsInline className="aspect-[3/4] w-full bg-black object-cover" />
                  : <img src={story.mediaUrl} alt={story.caption || 'Storia ScrollChat'} loading="lazy" className="aspect-[3/4] w-full bg-black object-cover" />}
                <div className="p-3">
                  <p className="text-sm">{story.caption || 'Storia ScrollChat'}</p>
                  <p className="mt-1 text-[11px] text-slate-400">Scade {formatDate(story.expires_at)}</p>
                  {currentUser?.id === story.user_id && <button
                    type="button"
                    onClick={() => deleteStory(story)}
                    disabled={deletingStoryId === story.id}
                    className="mt-3 rounded-full border border-rose-300/30 px-3 py-2 text-xs font-bold text-rose-200 disabled:opacity-50"
                  >{deletingStoryId === story.id ? 'Elimino…' : 'Elimina la tua Storia'}</button>}
                </div>
              </article>)}
            </div> : <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center">
              <div className="text-4xl">⭕</div>
              <h3 className="mt-3 text-lg font-extrabold">Nessuna Storia ancora</h3>
              <p className="mt-2 text-sm text-slate-300">Scegli una foto o un video e pubblica la tua prima Storia.</p>
            </div>}
          </section> : <section className="mt-5 space-y-4">
            {loading ? <p className="py-8 text-center text-sm text-slate-400">Caricamento feed…</p> :
              visiblePosts.length ? visiblePosts.map(renderPostCard) : <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center"><div className="text-4xl">🎬</div><h2 className="mt-3 text-xl font-extrabold">Il feed ti aspetta</h2><p className="mt-2 text-sm leading-6 text-slate-300">Pubblica il primo video o la prima foto per iniziare la community.</p></div>}
          </section>}
          <footer className="mt-6 text-center text-xs text-slate-500">ScrollChat · YOUR SOCIAL FLOW</footer>
        </section>
      </main>
    </>
  );
}
