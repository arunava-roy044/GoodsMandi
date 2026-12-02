'use client';

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { errorMessage, formatPrice } from '@/lib/utils';
import { CHAT_READ_EVENT, QUICK_REPLIES, dayLabel, isSameDay, messageTime } from '@/lib/chat';
import ReportModal from '@/components/reports/ReportModal';
import MyOfferActions from '@/components/listings/MyOfferActions';
import ChatPhoto from '@/components/chat/ChatPhoto';
import { discardChatPhoto, isPhotoOnlyText, PHOTO_ONLY_TEXT, uploadChatPhoto } from '@/lib/chatPhotos';
import { PHOTO_PICK_MAX_MB } from '@/lib/images';
import Avatar from '@/components/chat/Avatar';
import { Ticks } from '@/components/chat/ConversationList';

type Message = {
  id: string;
  message_text: string;
  sender_id: string;
  recipient_id: string;
  created_at: string;
  photo_path?: string | null;
  // Set when the sender deleted it for both people
  deleted_at?: string | null;
  // Only while a photo is still being sent: the file (for Retry) and its local preview
  localFile?: File;
  localPreview?: string;
  state?: 'pending' | 'failed';
};

type ListingInfo = {
  title: string;
  photos: string[] | null;
  asking_price: number;
  status: 'active' | 'sold' | 'removed';
  seller_id: string;
};

type ReadRow = { user_id: string; listing_id: string; other_user_id: string; last_read_at: string };

const MESSAGE_MAX = 1000;
const GROUP_GAP_MS = 5 * 60 * 1000;
const SAFETY_KEY = 'gm.chat.safetyTipDismissed';
const MESSAGE_COLUMNS = 'id, message_text, sender_id, recipient_id, created_at, photo_path, deleted_at';

// Add a message unless we already have it (our own sends arrive twice: insert result + realtime)
function withMessage(list: Message[], msg: Message): Message[] {
  if (list.some((m) => m.id === msg.id)) return list;
  return [...list, msg];
}

// Messages from the same person a few minutes apart are drawn as one group
function sameGroup(a: Message | undefined, b: Message | undefined): boolean {
  if (!a || !b) return false;
  return (
    a.sender_id === b.sender_id &&
    isSameDay(a.created_at, b.created_at) &&
    Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) < GROUP_GAP_MS
  );
}

function readSafetyDismissed(): boolean {
  try {
    return window.localStorage.getItem(SAFETY_KEY) === '1';
  } catch {
    return false;
  }
}

const noSubscribe = () => () => {};

// Timestamps come back in slightly different formats from queries and live updates
const ts = (iso: string) => new Date(iso).getTime();

export default function ChatThreadPage() {
  const params = useParams();
  const listingId = params.listingId as string;
  const recipientId = params.recipientId as string;

  const [supabase] = useState(() => createClient());
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<{ name: string | null; profile_photo_url: string | null } | null>(null);
  const [listing, setListing] = useState<ListingInfo | null>(null);
  const [theirLastRead, setTheirLastRead] = useState<string | null>(null);
  // Where you had read up to before opening this chat, for the "New messages" line
  const [myPreviousRead, setMyPreviousRead] = useState<string | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  // Set when one specific message is being reported (otherwise the whole chat is)
  const [reportingMessage, setReportingMessage] = useState<Message | null>(null);
  // A photo picked but not sent yet
  const [attachment, setAttachment] = useState<{ file: File; preview: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Hidden on the server, and on the client if it was dismissed before
  const safetyDismissedStored = useSyncExternalStore(noSubscribe, readSafetyDismissed, () => true);
  const [safetyDismissedNow, setSafetyDismissedNow] = useState(false);
  const showSafety = !safetyDismissedStored && !safetyDismissedNow;

  const scrollRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const didInitialScroll = useRef(false);

  const markRead = useCallback(async () => {
    const { error } = await supabase.rpc('mark_chat_read', { p_listing_id: listingId, p_other_user_id: recipientId });
    if (error) {
      console.error('Error marking chat read:', error.message);
      return;
    }
    // Refresh the chat list, the Chat badge and the notifications bell
    window.dispatchEvent(new Event(CHAT_READ_EVENT));
    window.dispatchEvent(new Event('notifications-read'));
  }, [supabase, listingId, recipientId]);

  // First open: jump to the "New messages" line if there is one, else the bottom.
  // After that: follow new messages if you're near the bottom, or if you sent it.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || loading) return;
    if (!didInitialScroll.current) {
      didInitialScroll.current = true;
      el.scrollTop = dividerRef.current ? Math.max(0, dividerRef.current.offsetTop - 80) : el.scrollHeight;
      return;
    }
    const last = messages[messages.length - 1];
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (nearBottom || last?.sender_id === currentUserId) el.scrollTop = el.scrollHeight;
  }, [messages, loading, currentUserId]);

  // Grow the text box with its content, up to about five lines
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [newMessage]);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;

    async function load() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;
        setCurrentUserId(user.id);

        if (user.id === recipientId) {
          setLoadError("You can't message yourself.");
          return;
        }

        const [recipientRes, listingRes, messagesRes, readsRes] = await Promise.all([
          supabase.from('profiles').select('name, profile_photo_url').eq('id', recipientId).maybeSingle(),
          supabase.from('listings').select('title, photos, asking_price, status, seller_id').eq('id', listingId).maybeSingle(),
          supabase
            .from('chat_messages')
            .select(MESSAGE_COLUMNS)
            .eq('listing_id', listingId)
            .or(`and(sender_id.eq.${user.id},recipient_id.eq.${recipientId}),and(sender_id.eq.${recipientId},recipient_id.eq.${user.id})`)
            .order('created_at', { ascending: true }),
          supabase
            .from('chat_reads')
            .select('user_id, last_read_at')
            .eq('listing_id', listingId)
            .or(`and(user_id.eq.${user.id},other_user_id.eq.${recipientId}),and(user_id.eq.${recipientId},other_user_id.eq.${user.id})`),
        ]);
        if (cancelled) return;
        if (messagesRes.error) throw messagesRes.error;

        const reads = (readsRes.data ?? []) as Pick<ReadRow, 'user_id' | 'last_read_at'>[];
        const loaded = messagesRes.data ?? [];
        setRecipient(recipientRes.data ?? null);
        setListing((listingRes.data as ListingInfo | null) ?? null);
        setMessages(loaded);
        setMyPreviousRead(reads.find((r) => r.user_id === user.id)?.last_read_at ?? null);
        setTheirLastRead(reads.find((r) => r.user_id === recipientId)?.last_read_at ?? null);

        if (loaded.length > 0) markRead();

        channel = supabase
          .channel(`chat:${listingId}:${[user.id, recipientId].sort().join(':')}`)
          // New messages in this conversation, from either side
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `listing_id=eq.${listingId}` },
            (payload) => {
              const msg = payload.new as Message;
              const fromThem = msg.sender_id === recipientId && msg.recipient_id === user.id;
              const fromMe = msg.sender_id === user.id && msg.recipient_id === recipientId;
              if (!fromThem && !fromMe) return;
              setMessages((prev) => withMessage(prev, msg));
              if (fromThem && document.visibilityState === 'visible') markRead();
            }
          )
          // A message deleted by its sender: show it as deleted on both screens
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `listing_id=eq.${listingId}` },
            (payload) => {
              const msg = payload.new as Message;
              if (!msg.deleted_at) return;
              setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)));
            }
          )
          // The other person opening this chat, for "Seen"
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'chat_reads', filter: `user_id=eq.${recipientId}` },
            (payload) => {
              const row = payload.new as Partial<ReadRow>;
              if (row.listing_id === listingId && row.other_user_id === user.id && row.last_read_at) {
                setTheirLastRead(row.last_read_at);
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.error('Error fetching chat thread:', errorMessage(err));
        if (!cancelled) setLoadError(errorMessage(err, "Couldn't load this chat."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [listingId, recipientId, supabase, markRead]);

  // Coming back to the tab counts as reading what arrived meanwhile
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && messages.some((m) => m.sender_id === recipientId)) markRead();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead, messages, recipientId]);

  const markFailed = (tempId: string, reason: string) => {
    // Keep it on screen, marked as not sent, so it can be retried
    setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, state: 'failed' } : m)));
    setSendError(reason);
  };

  const deliver = async (text: string, tempId: string, file?: File) => {
    if (!currentUserId) return;

    // A photo goes up first; the message that points at it is added after
    let photoPath: string | null = null;
    if (file) {
      try {
        photoPath = await uploadChatPhoto(supabase, currentUserId, listingId, file);
      } catch (err) {
        console.error('Error uploading chat photo:', errorMessage(err));
        markFailed(tempId, errorMessage(err, "Photo didn't send. Check your connection, then tap Retry."));
        return;
      }
    }

    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        listing_id: listingId,
        sender_id: currentUserId,
        recipient_id: recipientId,
        message_text: text || (photoPath ? PHOTO_ONLY_TEXT : text),
        ...(photoPath ? { photo_path: photoPath } : {}),
      })
      .select(MESSAGE_COLUMNS)
      .single();

    if (error || !data) {
      console.error('Error sending message:', errorMessage(error));
      // The file never became a message, so don't leave it behind (Retry uploads again)
      if (photoPath) void discardChatPhoto(supabase, photoPath);
      markFailed(
        tempId,
        error?.code === '42501'
          ? "You can't send messages in this chat. The listing may be gone, or this person hasn't made an offer or written to you yet."
          : "Message didn't send. Check your connection, then tap Retry."
      );
      return;
    }

    setMessages((prev) => {
      const pending = prev.find((m) => m.id === tempId);
      if (pending?.localPreview) URL.revokeObjectURL(pending.localPreview);
      return withMessage(prev.filter((m) => m.id !== tempId), data);
    });
  };

  const send = async () => {
    const text = newMessage.trim().slice(0, MESSAGE_MAX);
    const photo = attachment;
    if ((!text && !photo) || !currentUserId) return;

    // Show the message straight away; swap in the saved row when the insert returns
    const tempId = `pending-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        message_text: text || (photo ? PHOTO_ONLY_TEXT : ''),
        sender_id: currentUserId,
        recipient_id: recipientId,
        created_at: new Date().toISOString(),
        localFile: photo?.file,
        localPreview: photo?.preview,
        state: 'pending',
      },
    ]);
    setNewMessage('');
    setAttachment(null); // the preview URL now belongs to the message above
    setSendError(null);
    inputRef.current?.focus();
    await deliver(text, tempId, photo?.file);
  };

  const retry = async (msg: Message) => {
    setSendError(null);
    setMessages((prev) => [
      ...prev.filter((m) => m.id !== msg.id),
      { ...msg, created_at: new Date().toISOString(), state: 'pending' },
    ]);
    await deliver(isPhotoOnlyText(msg.message_text) ? '' : msg.message_text, msg.id, msg.localFile);
  };

  const discard = (msg: Message) => {
    if (msg.localPreview) URL.revokeObjectURL(msg.localPreview);
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    setSendError(null);
  };

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    setSendError(null);
    if (!file.type.startsWith('image/')) {
      setSendError('Only photos can be sent in chat.');
      return;
    }
    if (file.size > PHOTO_PICK_MAX_MB * 1024 * 1024) {
      setSendError(`That photo is over ${PHOTO_PICK_MAX_MB} MB.`);
      return;
    }
    setAttachment((previous) => {
      if (previous) URL.revokeObjectURL(previous.preview);
      return { file, preview: URL.createObjectURL(file) };
    });
  };

  const clearAttachment = () => {
    setAttachment((previous) => {
      if (previous) URL.revokeObjectURL(previous.preview);
      return null;
    });
  };

  // Delete one of your own sent messages, for both people
  const deleteMessage = async (msg: Message) => {
    if (!window.confirm('Delete this message for everyone? This can’t be undone.')) return;
    const before = messages;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, message_text: 'This message was deleted', photo_path: null, deleted_at: new Date().toISOString() } : m
      )
    );
    const { error } = await supabase.rpc('delete_chat_message', { p_message: msg.id });
    if (error) {
      console.error('Error deleting message:', error.message);
      setMessages(before);
      setSendError("Couldn't delete that message. Please try again.");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter adds a new line
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const dismissSafety = () => {
    setSafetyDismissedNow(true);
    try {
      window.localStorage.setItem(SAFETY_KEY, '1');
    } catch {
      // Private browsing: the tip just shows again next time
    }
  };

  const displayName = recipient?.name || 'Student';
  const recipientPhoto = recipient?.profile_photo_url ?? null;
  const iAmSeller = !!listing && listing.seller_id === currentUserId;
  const listingPhoto = listing?.photos?.[0] ?? null;

  // First message from them that arrived after you last looked
  const firstUnreadIndex = myPreviousRead
    ? messages.findIndex((m) => m.sender_id === recipientId && !m.state && ts(m.created_at) > ts(myPreviousRead))
    : -1;

  const lastMessage = messages[messages.length - 1];
  const quickReplies = iAmSeller
    ? QUICK_REPLIES.seller.filter((reply) => listing?.status === 'sold' || !reply.includes('sold'))
    : QUICK_REPLIES.buyer;
  const showQuickReplies =
    !loading && !loadError && !newMessage && (!lastMessage || lastMessage.sender_id !== currentUserId);

  return (
    <div className="flex h-full flex-col overflow-hidden glass-card">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-3 py-2.5 sm:px-4">
        <Link href="/chat" className="rounded-md p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white lg:hidden" aria-label="Back to messages">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        {loading ? (
          <div className="flex flex-1 items-center gap-3">
            <div className="skeleton h-10 w-10 rounded-full" />
            <div className="skeleton h-4 w-32" />
          </div>
        ) : (
          <Link href={`/profile/${recipientId}`} className="group flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={displayName} photo={recipientPhoto} />
            <span className="min-w-0">
              <span className="block truncate font-medium text-slate-900 dark:text-white group-hover:underline">{displayName}</span>
              <span className="block truncate text-xs text-slate-500">
                {listing ? (iAmSeller ? 'Interested in your item' : 'Seller') : 'View profile'}
              </span>
            </span>
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            setReportingMessage(null);
            setIsReportModalOpen(true);
          }}
          className="rounded-md px-2.5 py-1.5 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400"
        >
          Report
        </button>
      </div>

      {/* The item being discussed */}
      {!loading && !loadError && (
        listing ? (
          <Link
            href={`/listings/${listingId}`}
            className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-3 py-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/40 sm:px-4"
          >
            <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              {listingPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={listingPhoto} alt="" className="h-full w-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{listing.title}</span>
              <span className="block text-sm text-brand-600 dark:text-brand-400">{formatPrice(Number(listing.asking_price))}</span>
            </span>
            {listing.status === 'active' ? (
              <span className="badge-success shrink-0">Available</span>
            ) : listing.status === 'sold' ? (
              <span className="badge-neutral shrink-0">Sold</span>
            ) : (
              <span className="badge-danger shrink-0">Removed</span>
            )}
            <svg className="h-4 w-4 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        ) : (
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-4 py-2.5 text-sm text-slate-500">
            This listing is no longer available.
          </div>
        )
      )}

      {/* The buyer's own offer: withdraw it, or cancel once accepted */}
      {!loading && !loadError && listing && !iAmSeller && <MyOfferActions listingId={listingId} compact />}

      {/* Messages */}
      <div ref={scrollRef} className="relative flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950/40 px-3 py-4 sm:px-4">
        {showSafety && !loading && !loadError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-500/20 bg-amber-50 dark:bg-amber-500/5 px-3 py-2.5 text-sm text-amber-800 dark:text-amber-200/90">
            <svg className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3l8 4v5c0 4.5-3.4 8.4-8 9-4.6-.6-8-4.5-8-9V7l8-4z" />
            </svg>
            <p className="flex-1">Meet in a public spot on campus and check the item before you pay. Never pay in advance.</p>
            <button type="button" onClick={dismissSafety} className="shrink-0 rounded p-0.5 text-amber-700/80 dark:text-amber-300/70 hover:text-amber-800 dark:hover:text-amber-200" aria-label="Dismiss safety tip">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <div className="skeleton h-9 w-1/2" />
            <div className="skeleton h-9 w-2/5 ml-auto" />
            <div className="skeleton h-9 w-1/3" />
          </div>
        ) : loadError ? (
          <div className="h-full flex items-center justify-center text-center text-slate-600 dark:text-slate-400 px-6">{loadError}</div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <Avatar name={displayName} photo={recipientPhoto} size="lg" />
            <p className="mt-3 text-slate-800 dark:text-slate-200">Say hi to {displayName}</p>
            <p className="mt-1 text-sm text-slate-500">Agree on a price, then a time and a place on campus to meet.</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender_id === currentUserId;
            const previous = messages[index - 1];
            const next = messages[index + 1];
            const newDay = !previous || !isSameDay(previous.created_at, msg.created_at);
            const showDivider = index === firstUnreadIndex && index > 0;
            const startsGroup = newDay || showDivider || !sameGroup(previous, msg);
            const endsGroup = !sameGroup(msg, next) || index + 1 === firstUnreadIndex;
            const seen = isMe && !msg.state && !!theirLastRead && ts(theirLastRead) >= ts(msg.created_at);

            // Squared-off corners join a group's bubbles; the last one gets the little tail
            const corners = isMe
              ? `rounded-2xl ${startsGroup ? '' : 'rounded-tr-md'} ${endsGroup ? 'rounded-br-sm' : 'rounded-br-md'}`
              : `rounded-2xl ${startsGroup ? '' : 'rounded-tl-md'} ${endsGroup ? 'rounded-bl-sm' : 'rounded-bl-md'}`;

            return (
              <Fragment key={msg.id}>
                {newDay && (
                  <div className="flex justify-center py-2">
                    <span className="rounded-full border border-slate-200 dark:border-transparent bg-white dark:bg-slate-800 px-3 py-0.5 text-xs text-slate-600 dark:text-slate-400">{dayLabel(msg.created_at)}</span>
                  </div>
                )}
                {showDivider && (
                  <div ref={dividerRef} className="my-3 flex items-center gap-3" role="separator">
                    <span className="h-px flex-1 bg-brand-500/30" />
                    <span className="text-xs font-medium text-brand-600 dark:text-brand-400">New messages</span>
                    <span className="h-px flex-1 bg-brand-500/30" />
                  </div>
                )}
                <div className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'} ${startsGroup ? 'mt-3' : 'mt-0.5'}`}>
                  {!isMe && (
                    <span className="w-7 shrink-0">
                      {endsGroup && <Avatar name={displayName} photo={recipientPhoto} size="sm" />}
                    </span>
                  )}
                  {isMe && !msg.state && !msg.deleted_at && (
                    <button
                      type="button"
                      onClick={() => deleteMessage(msg)}
                      className="mb-1 shrink-0 self-end rounded-full p-1.5 text-slate-400 opacity-70 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 hover:opacity-100 focus-visible:opacity-100"
                      aria-label="Delete this message"
                      title="Delete this message"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.87 12.14A2 2 0 0116.14 21H7.86a2 2 0 01-1.99-1.86L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  )}
                  <div className={`flex min-w-0 max-w-[80%] flex-col sm:max-w-[65%] ${isMe ? 'items-end' : 'items-start'}`}>
                    {msg.deleted_at ? (
                      <div className={`${corners} flex items-center gap-1.5 border border-dashed border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-sm italic text-slate-500 dark:text-slate-400`}>
                        <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.36 18.36A9 9 0 015.64 5.64m12.72 12.72A9 9 0 005.64 5.64m12.72 12.72L5.64 5.64" />
                        </svg>
                        {isMe ? 'You deleted this message' : 'This message was deleted'}
                        <span className="ml-1 not-italic text-[11px] text-slate-400 dark:text-slate-500">{messageTime(msg.created_at)}</span>
                      </div>
                    ) : (
                    <div
                      className={`${corners} px-3.5 py-2 shadow-sm ${
                        isMe
                          ? msg.state === 'failed'
                            ? 'border border-red-500/40 bg-red-50 dark:bg-red-900/40 text-red-800 dark:text-red-100'
                            : 'bg-brand-600 dark:bg-brand-700 text-white shadow-sm'
                          : 'border border-slate-200 dark:border-transparent bg-white text-slate-900 dark:bg-slate-800 shadow-sm dark:text-slate-100'
                      } ${msg.state === 'pending' ? 'opacity-70' : ''}`}
                    >
                      {(msg.localPreview || msg.photo_path) && (
                        <ChatPhoto path={msg.photo_path} localUrl={msg.localPreview} />
                      )}
                      {!((msg.localPreview || msg.photo_path) && isPhotoOnlyText(msg.message_text)) && (
                        <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-[15px] leading-snug">{msg.message_text}</p>
                      )}
                      <p className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${isMe ? 'text-brand-100/70' : 'text-slate-600 dark:text-slate-400'}`}>
                        {msg.state === 'pending' ? (
                          'Sending...'
                        ) : msg.state === 'failed' ? (
                          <span className="text-red-700 dark:text-red-300">Not sent</span>
                        ) : (
                          <>
                            {messageTime(msg.created_at)}
                            {isMe && <Ticks seen={seen} className={seen ? '' : '!text-brand-100/60'} />}
                          </>
                        )}
                      </p>
                    </div>
                    )}
                    {msg.state === 'failed' && (
                      <div className="mt-1 flex gap-3 text-xs">
                        <button type="button" onClick={() => retry(msg)} className="font-medium text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300">
                          Retry
                        </button>
                        <button type="button" onClick={() => discard(msg)} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                  {!isMe && !msg.state && !msg.deleted_at && (
                    <button
                      type="button"
                      onClick={() => {
                        setReportingMessage(msg);
                        setIsReportModalOpen(true);
                      }}
                      className="mb-1 shrink-0 self-end rounded-full p-1.5 text-slate-400 opacity-70 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-red-600 hover:opacity-100 focus-visible:opacity-100"
                      aria-label="Report this message"
                      title="Report this message"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 21V4m0 0h11l-2 4 2 4H5" />
                      </svg>
                    </button>
                  )}
                </div>
              </Fragment>
            );
          })
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-slate-200 dark:border-slate-800 px-3 py-3 sm:px-4">
        {!loadError && (
          <p
            role="note"
            className="mb-2 flex items-center gap-2 rounded-md border border-amber-300/70 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/[0.06] px-3 py-1.5 text-xs text-amber-900 dark:text-amber-200/90"
          >
            <svg className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <span>
              <span className="font-semibold">Stay safe:</span> never share your phone number or personal information in chat.
            </span>
          </p>
        )}
        {sendError && <p className="mb-2 text-sm text-red-600 dark:text-red-400" role="alert">{sendError}</p>}
        {showQuickReplies && (
          <div className="no-scrollbar -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-0.5" aria-label="Quick replies">
            {quickReplies.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => {
                  setNewMessage(reply);
                  inputRef.current?.focus();
                }}
                className="shrink-0 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 transition-colors hover:border-brand-500/60 hover:text-slate-900 dark:hover:text-white"
              >
                {reply}
              </button>
            ))}
          </div>
        )}
        {attachment && (
          <div className="mb-2 flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
            <img src={attachment.preview} alt="Photo to send" className="h-14 w-14 rounded-md object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm text-slate-600 dark:text-slate-400">
              Photo ready. Add a message if you like, then send.
            </span>
            <button type="button" onClick={clearAttachment} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-red-600" aria-label="Remove photo">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              pickPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || !!loadError}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
            aria-label="Attach a photo"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 9a2 2 0 012-2h1.5l1-1.5h9l1 1.5H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z" />
            </svg>
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={newMessage}
            maxLength={MESSAGE_MAX}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={loadError ? '' : attachment ? 'Add a message (optional)' : 'Write a message'}
            aria-label="Message"
            disabled={loading || !!loadError}
            className="input-field flex-1 resize-none rounded-2xl leading-snug"
          />
          <button
            type="submit"
            disabled={(!newMessage.trim() && !attachment) || loading || !!loadError}
            className="btn-primary flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full p-0"
            aria-label="Send message"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </form>
        {newMessage.length > MESSAGE_MAX - 200 && (
          <p className="mt-1 text-right text-xs text-slate-500">{newMessage.length}/{MESSAGE_MAX}</p>
        )}
      </div>

      <ReportModal
        key={reportingMessage?.id ?? 'chat'}
        isOpen={isReportModalOpen}
        onClose={() => {
          setIsReportModalOpen(false);
          setReportingMessage(null);
        }}
        reportedUserId={recipientId}
        reportedListingId={listingId}
        subject={reportingMessage ? 'message' : 'chat'}
        reportedMessage={
          reportingMessage
            ? { id: reportingMessage.id, text: reportingMessage.message_text, hasPhoto: !!reportingMessage.photo_path }
            : undefined
        }
      />
    </div>
  );
}
