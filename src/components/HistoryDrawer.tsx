import { useEffect, useMemo } from 'react'
import { Download, History, Trash2, X } from 'lucide-react'
import type { HistoryItem, LocalUser } from '../lib/localStore'

interface HistoryDrawerProps {
  open: boolean
  user: LocalUser | null
  items: HistoryItem[]
  onClose: () => void
  onDownloadItem: (item: HistoryItem) => void
  onDeleteItem: (id: string) => void
  onClearAll: () => void
}

function HistoryCard({
  item,
  onDownload,
  onDelete,
}: {
  item: HistoryItem
  onDownload: () => void
  onDelete: () => void
}) {
  const previewUrl = useMemo(() => URL.createObjectURL(item.blob), [item.blob])

  useEffect(() => {
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const timeLabel = new Date(item.createdAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <div className="rounded-xl border border-black/8 bg-white overflow-hidden group">
      <div className="aspect-4/3 checker-light relative overflow-hidden">
        <img
          src={previewUrl}
          alt={item.fileName}
          className="w-full h-full object-contain"
        />
      </div>
      <div className="p-2.5">
        <div className="text-[12px] font-semibold text-[#141517] truncate">
          {item.fileName}
        </div>
        <div className="text-[10.5px] text-[#6E717A] truncate mt-0.5">
          {item.backgroundName} · {timeLabel}
        </div>
        <div className="flex items-center gap-1.5 mt-2">
          <button
            onClick={onDownload}
            className="flex-1 py-1.5 rounded-lg bg-[#141517] hover:bg-[#27292F] text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
          >
            <Download className="w-3 h-3" />
            Download
          </button>
          <button
            onClick={onDelete}
            title="Delete"
            className="p-1.5 rounded-lg border border-black/10 text-[#6E717A] hover:text-[#DC2626] hover:bg-[#FEF2F2] hover:border-[#FECACA] cursor-pointer transition"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  )
}

export function HistoryDrawer({
  open,
  user,
  items,
  onClose,
  onDownloadItem,
  onDeleteItem,
  onClearAll,
}: HistoryDrawerProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm h-full bg-[#F8F8F7] border-l border-black/10 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-white border-b border-black/8 flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[#141517] flex items-center gap-2">
              <History className="w-4 h-4 text-[#4F46E5]" />
              Saved History
            </h2>
            {user && (
              <p className="text-[11.5px] text-[#6E717A] mt-0.5 truncate max-w-[230px]">
                {user.name} · {user.email}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close history"
            className="p-1.5 rounded-lg text-[#6E717A] hover:bg-[#F3F4F6] hover:text-[#141517] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
              <div className="w-12 h-12 rounded-2xl bg-white border border-black/8 flex items-center justify-center mb-3 text-[#8E929B]">
                <History className="w-5 h-5" />
              </div>
              <p className="text-[13.5px] font-semibold text-[#141517] mb-1">
                No saved edits yet
              </p>
              <p className="text-[12px] text-[#6E717A]">
                Every image you download while signed in is saved here on this browser automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {items.map((item) => (
                <HistoryCard
                  key={item.id}
                  item={item}
                  onDownload={() => onDownloadItem(item)}
                  onDelete={() => onDeleteItem(item.id)}
                />
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-4 py-3 bg-white border-t border-black/8 flex items-center justify-between">
            <span className="text-[11.5px] text-[#6E717A]">
              {items.length} saved locally
            </span>
            <button
              onClick={onClearAll}
              className="text-[12px] font-medium text-[#DC2626] hover:underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
