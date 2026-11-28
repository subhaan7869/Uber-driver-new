import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  FileCheck,
  Mail,
  MessageSquare,
  Package,
  Send,
  Sparkles,
} from 'lucide-react';
import { InboxThread } from '../types/driver';

interface InboxViewProps {
  threads: InboxThread[];
  onBack: () => void;
  onMarkRead: (threadId: string) => void;
  onReplyThread: (threadId: string, text: string) => void;
  onConfirmLostItemReturn?: (threadId: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  threads,
  onBack,
  onMarkRead,
  onReplyThread,
  onConfirmLostItemReturn,
}) => {
  const [subTab, setSubTab] = useState<'notifications' | 'support'>('support');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const notifUnread = threads.filter((t) => t.tab === 'notifications' && t.unread).length;
  const supportUnread = threads.filter((t) => t.tab === 'support' && t.unread).length;

  const filteredThreads = threads.filter((t) => t.tab === subTab);
  const selectedThread = threads.find((t) => t.id === activeThreadId) || null;

  const renderRowIcon = (type: InboxThread['iconType']) => {
    switch (type) {
      case 'chat':
        return <MessageSquare className="w-5 h-5 text-black dark:text-white fill-black dark:fill-white" />;
      case 'mail':
        return <Mail className="w-5 h-5 text-black dark:text-white fill-black/85 dark:fill-white/85" />;
      case 'doc':
        return <FileCheck className="w-5 h-5 text-[#05944F]" />;
      case 'promo':
        return <Sparkles className="w-5 h-5 text-[#276EF1]" />;
    }
  };

  const handleOpenThread = (thread: InboxThread) => {
    if (thread.unread) onMarkRead(thread.id);
    setActiveThreadId(thread.id);
  };

  const handleSendReply = () => {
    if (!selectedThread || !replyText.trim()) return;
    onReplyThread(selectedThread.id, replyText.trim());
    setReplyText('');
  };

  if (selectedThread) {
    return (
      <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#0D0E12] overflow-hidden">
        <div className="px-4 pt-[max(16px,calc(env(safe-area-inset-top,0px)+10px))] lg:pt-4 pb-3.5 bg-white/92 dark:bg-[#0D0E12]/92 backdrop-blur-xl border-b border-black/6 dark:border-white/8 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveThreadId(null)}
            className="w-11 h-11 rounded-full bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 flex items-center justify-center shrink-0"
            aria-label="Back to Inbox"
          >
            <ChevronLeft className="w-6 h-6 text-black dark:text-white" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold text-black dark:text-white truncate">
              {selectedThread.title}
            </h2>
            <p className="text-[12px] text-[#545454] dark:text-neutral-400">
              Uber Support · {selectedThread.timeAgo}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFAFA] dark:bg-[#141416]">
          {selectedThread.lostItemReturn && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#1E2026] border border-[#276EF1]/30 space-y-2.5 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E8F0FE] dark:bg-[#276EF1]/20 text-[#276EF1] flex items-center justify-center shrink-0">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[14px] font-extrabold text-black dark:text-white">
                      Lost Property: {selectedThread.lostItemReturn.itemLabel}
                    </p>
                    <p className="text-[12px] text-[#545454] dark:text-neutral-400">
                      Rider: {selectedThread.lostItemReturn.riderName}
                    </p>
                  </div>
                </div>
                <span className="text-[14px] font-extrabold text-[#05944F] tabular-nums">
                  +£{selectedThread.lostItemReturn.feeAmount.toFixed(2)}
                </span>
              </div>
              {selectedThread.lostItemReturn.returned ? (
                <div className="h-10 rounded-xl bg-[#E6F4EA] dark:bg-emerald-950/50 text-[#05944F] text-[13px] font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Returned · £{selectedThread.lostItemReturn.feeAmount.toFixed(2)} Fee Credited</span>
                </div>
              ) : (
                onConfirmLostItemReturn && (
                  <button
                    type="button"
                    onClick={() => onConfirmLostItemReturn(selectedThread.id)}
                    className="w-full h-11 rounded-xl bg-[#276EF1] hover:bg-[#1E5CD4] text-white text-[13.5px] font-bold transition-colors"
                  >
                    Confirm Item Returned (+£{selectedThread.lostItemReturn.feeAmount.toFixed(2)})
                  </button>
                )
              )}
            </div>
          )}
          {selectedThread.messages.map((msg) => (
            <div
              key={msg.id}
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${
                msg.sender === 'driver'
                  ? 'ml-auto bg-black dark:bg-[#276EF1] text-white'
                  : 'bg-white dark:bg-[#1E2026] border border-[#E6E6E6] dark:border-white/10 text-black dark:text-white'
              }`}
            >
              <p>{msg.text}</p>
              <p
                className={`text-[11px] mt-1 ${
                  msg.sender === 'driver' ? 'text-white/65' : 'text-[#757575] dark:text-neutral-400'
                }`}
              >
                {msg.timestamp}
              </p>
            </div>
          ))}
        </div>

        <div className="p-3 bg-white dark:bg-[#0E0F12] border-t border-[#EEEEEE] dark:border-white/10 flex items-center gap-2">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendReply()}
            placeholder="Reply to Uber Support..."
            className="flex-1 h-11 px-4 rounded-xl bg-[#F3F3F3] dark:bg-white/10 text-[14px] text-black dark:text-white placeholder:text-[#757575] dark:placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-[#276EF1]"
          />
          <button
            type="button"
            onClick={handleSendReply}
            className="w-11 h-11 rounded-xl bg-black dark:bg-[#276EF1] text-white flex items-center justify-center hover:bg-neutral-800 dark:hover:bg-[#1E5CD4] transition-colors shrink-0"
            aria-label="Send support reply"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-[#0D0E12]">
      <div className="sticky top-0 z-20 px-5 pt-[max(16px,calc(env(safe-area-inset-top,0px)+10px))] lg:pt-5 pb-3 bg-white/92 dark:bg-[#0D0E12]/92 backdrop-blur-xl flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-11 h-11 rounded-full bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 active:scale-95 flex items-center justify-center transition-all shrink-0"
          aria-label="Back to Map"
        >
          <ChevronLeft className="w-6 h-6 text-black dark:text-white" />
        </button>
        <h1 className="text-[28px] font-extrabold tracking-tight text-black dark:text-white">
          Inbox
        </h1>
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-2 border-b border-[#EEEEEE] dark:border-white/10">
        <button
          type="button"
          onClick={() => setSubTab('notifications')}
          className={`relative py-3.5 flex items-center justify-center gap-2 text-[15px] font-bold transition-colors ${
            subTab === 'notifications'
              ? 'text-black dark:text-white'
              : 'text-[#6B6B6B] dark:text-neutral-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <span>Notifications</span>
          {notifUnread > 0 && (
            <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#276EF1] text-white text-[12px] font-bold flex items-center justify-center tabular-nums">
              {notifUnread}
            </span>
          )}
          {subTab === 'notifications' && (
            <span className="absolute bottom-0 inset-x-0 h-[3px] bg-black dark:bg-[#276EF1]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('support')}
          className={`relative py-3.5 flex items-center justify-center gap-2 text-[15px] font-bold transition-colors ${
            subTab === 'support'
              ? 'text-black dark:text-white'
              : 'text-[#6B6B6B] dark:text-neutral-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <span>Support</span>
          {supportUnread > 0 && (
            <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#276EF1] text-white text-[12px] font-bold flex items-center justify-center tabular-nums">
              {supportUnread}
            </span>
          )}
          {subTab === 'support' && (
            <span className="absolute bottom-0 inset-x-0 h-[3px] bg-black dark:bg-[#276EF1]" />
          )}
        </button>
      </div>

      <div className="px-5 pt-5 pb-6">
        <h2 className="text-[22px] font-extrabold tracking-tight text-black dark:text-white mb-3">
          {subTab === 'support' ? 'Active' : 'Updates'}
        </h2>

        <div className="divide-y divide-[#EEEEEE] dark:divide-white/10">
          {filteredThreads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              onClick={() => handleOpenThread(thread)}
              className="w-full py-4 flex items-start gap-4 text-left hover:bg-[#FAFAFA] dark:hover:bg-white/5 transition-colors"
            >
              <div className="w-8 h-8 flex items-center justify-center mt-0.5 shrink-0">
                {renderRowIcon(thread.iconType)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[16px] font-bold text-black dark:text-white leading-snug">
                    {thread.title}
                  </p>
                  <span className="text-[13px] text-[#6B6B6B] dark:text-neutral-400 whitespace-nowrap shrink-0">
                    {thread.timeAgo}
                  </span>
                </div>
                <p className="text-[14px] text-[#545454] dark:text-neutral-400 truncate mt-1">
                  {thread.preview}
                </p>
                {thread.statusText && (
                  <p className="text-[14px] font-semibold text-[#276EF1] mt-1.5">
                    {thread.statusText}
                  </p>
                )}
              </div>

              <div className="w-4 flex items-center justify-center pt-5 shrink-0">
                {thread.unread && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#276EF1]" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
