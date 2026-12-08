import React, { useEffect, useRef } from 'react';
import { Megaphone, Settings2 } from 'lucide-react';
import { useI18n } from '../i18n';

declare global {
  interface Window {
    yaContextCb?: Array<() => void>;
    Ya?: {
      Context?: {
        AdvManager?: {
          render: (params: {
            blockId: string;
            renderTo: string;
            darkTheme?: boolean;
            async?: boolean;
            onError?: (err: unknown) => void;
          }) => void;
        };
      };
    };
  }
}

export interface YandexAdSlotProps {
  slotId: string;
  blockId?: string;
  enabled?: boolean;
  showPlaceholder?: boolean;
  variant?: 'banner' | 'sidebar';
  isDark?: boolean;
  onConfigure?: () => void;
  className?: string;
}

export const YandexAdSlot: React.FC<YandexAdSlotProps> = ({
  slotId,
  blockId = '',
  enabled = true,
  showPlaceholder = true,
  variant = 'banner',
  isDark = false,
  onConfigure,
  className = '',
}) => {
  const { tr } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cleanBlockId = blockId.trim();
  const hasValidBlock = /^R-[A-Z]-\d+-\d+$/i.test(cleanBlockId) || cleanBlockId.length >= 6;

  useEffect(() => {
    if (!enabled || !hasValidBlock) return;
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = '';
    window.yaContextCb = window.yaContextCb || [];
    window.yaContextCb.push(() => {
      try {
        window.Ya?.Context?.AdvManager?.render({
          blockId: cleanBlockId,
          renderTo: slotId,
          darkTheme: isDark,
        });
      } catch {
        // Ignore YAN render errors when offline or blocked
      }
    });
  }, [enabled, hasValidBlock, cleanBlockId, slotId, isDark]);

  if (!enabled) return null;
  if (!hasValidBlock && !showPlaceholder) return null;

  if (variant === 'sidebar') {
    return (
      <div
        data-yandex-slot={slotId}
        className={`no-print rounded-xl border border-white/10 bg-white/[0.04] p-2.5 ${className}`}
      >
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/45">
          <span>{tr('Reklama', 'Реклама')}</span>
          <span>RSYA</span>
        </div>
        <div
          id={slotId}
          ref={containerRef}
          className="flex min-h-[110px] w-full flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-2 py-3 text-center"
        >
          {!hasValidBlock && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-white/65">
                {tr('Yandex RSYA bloki', 'Блок РСЯ Яндекса')}
              </div>
              <div className="font-mono text-[10px] text-white/40">#{slotId}</div>
              {onConfigure && (
                <button
                  type="button"
                  onClick={onConfigure}
                  className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10px] font-semibold text-white/80 transition-colors hover:bg-white/20"
                >
                  <Settings2 className="h-3 w-3" />
                  {tr('Ulash', 'Настроить')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label={tr('Reklama maydoni', 'Рекламный блок')}
      data-yandex-slot={slotId}
      className={`no-print rounded-2xl border border-[#ecebf3] bg-white/85 px-4 py-3 dark:border-[#2b2750] dark:bg-[#18152f]/85 ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8a87a6] dark:text-[#9d9abb]">
          <Megaphone className="h-3 w-3 text-[#4f46e5] dark:text-[#8079ff]" />
          {tr('Reklama · Yandex Advertising Network', 'Реклама · Рекламная сеть Яндекса')}
        </span>
        {!hasValidBlock && onConfigure && (
          <button
            type="button"
            onClick={onConfigure}
            className="inline-flex items-center gap-1 rounded-lg border border-[#ecebf3] bg-[#f5f4fd] px-2.5 py-1 text-[11px] font-bold text-[#4f46e5] transition-colors hover:bg-indigo-100 dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#8079ff]"
          >
            <Settings2 className="h-3 w-3" />
            {tr('Blok ID ulash', 'Подключить ID блока')}
          </button>
        )}
      </div>

      <div
        id={slotId}
        ref={containerRef}
        className="flex min-h-[90px] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#dcd9ef] bg-[#faf9ff] px-3 py-2 text-center dark:border-[#2b2750] dark:bg-[#141129]"
      >
        {!hasValidBlock && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#8a87a6] dark:text-[#9d9abb]">
            <span className="font-semibold text-[#5d5a78] dark:text-[#bbb8d6]">
              {tr(
                'Yandex RSYA reklama joyi tayyor',
                'Место для рекламы РСЯ Яндекса готово'
              )}
            </span>
            <span className="rounded bg-[#ecebf3] px-1.5 py-0.5 font-mono text-[11px] text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]">
              #{slotId}
            </span>
            <span className="text-[11px]">
              {tr(
                'Sozlamalarda R-A-... ID ni kiriting',
                'Укажите ID блока R-A-... в настройках'
              )}
            </span>
          </div>
        )}
      </div>
    </aside>
  );
};
