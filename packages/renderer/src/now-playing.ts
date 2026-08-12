/**
 * Çalar kartı bileşen ağacı — docs/06-gorsel-katman.md § 2.
 *
 * Satori React elemanlarını kabul eder; burada JSX yerine küçük bir `h()`
 * yardımcısıyla düz nesne ağacı kuruluyor. Böylece paket JSX derleyici
 * yapılandırması taşımıyor ve ağaç doğrudan test edilebiliyor.
 *
 * Satori'nin CSS alt kümesiyle sınırlıyız: flexbox var, grid yok. Her
 * kapsayıcının `display: flex` olması gerekir (ADR 0002'deki kabul).
 */

import type { Theme } from './theme.js';

export const CARD_WIDTH = 1000;
export const CARD_HEIGHT = 320;

export type CardState = 'playing' | 'paused' | 'loading' | 'uncertain';

export interface NowPlayingProps {
  readonly title: string;
  readonly artist: string;
  readonly album?: string;
  readonly positionMs: number;
  readonly durationMs: number;
  readonly state: CardState;
  readonly theme: Theme;
  /** Ölçüm sonucu — sabit bir pazarlama yazısı değil (docs/05 § 7). */
  readonly qualityBadge?: string;
  /** Kanal bitrate'i tavanın altındaysa gösterilecek uyarı. */
  readonly bitrateWarning?: string;
  readonly requestedBy?: string;
  readonly nextUp?: string;
  /** Sync aktifse kaynak kullanıcının görünen adı. */
  readonly syncedWith?: string;
  /** data: URI veya http URL. Yoksa yer tutucu çizilir. */
  readonly artworkUrl?: string;
}

interface Element {
  type: string;
  props: Record<string, unknown>;
}

function h(
  type: string,
  props: Record<string, unknown> = {},
  ...children: (Element | string | false | null | undefined)[]
): Element {
  const kids = children.filter((c): c is Element | string => Boolean(c));
  return {
    type,
    props: {
      ...props,
      ...(kids.length > 0 ? { children: kids.length === 1 ? kids[0] : kids } : {}),
    },
  };
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** İlerleme oranı, 0..1 arasında kırpılmış. */
export function progressRatio(positionMs: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return Math.max(0, Math.min(1, positionMs / durationMs));
}

const PAD = 40;
const ART = 220;

/**
 * Tek satıra kırpma. Satori'de `lineClamp` blok bağlamı gerektirir ve flex
 * kutularında sarmayı engellemez; güvenilir yol nowrap + hidden + ellipsis
 * üçlüsüdür. Bu olmadan uzun başlıklar kartı aşağı doğru taşırır.
 */
const CLAMP_ONE_LINE = {
  display: 'block',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
} as const;

function artwork(props: NowPlayingProps): Element {
  const dimmed = props.state === 'paused';
  if (props.artworkUrl === undefined) {
    return h('div', {
      style: {
        display: 'flex',
        width: ART,
        height: ART,
        borderRadius: 16,
        backgroundColor: props.theme.trackBar,
        opacity: dimmed ? 0.6 : 1,
      },
    });
  }
  return h('img', {
    src: props.artworkUrl,
    width: ART,
    height: ART,
    style: { borderRadius: 16, opacity: dimmed ? 0.6 : 1 },
  });
}

function header(props: NowPlayingProps): Element {
  const label =
    props.state === 'loading'
      ? 'YÜKLENİYOR'
      : props.state === 'paused'
        ? 'DURAKLATILDI'
        : props.syncedWith !== undefined
          ? `${props.syncedWith} İLE SENKRON`
          : 'ŞİMDİ ÇALIYOR';

  return h(
    'div',
    {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: 2,
          color: props.theme.accent,
        },
      },
      label,
    ),
    props.qualityBadge !== undefined &&
      h(
        'div',
        {
          style: {
            display: 'flex',
            fontSize: 18,
            color: props.theme.muted,
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: props.theme.trackBar,
            borderRadius: 999,
            padding: '6px 16px',
          },
        },
        props.qualityBadge,
      ),
  );
}

function progressBar(props: NowPlayingProps): Element {
  const ratio = progressRatio(props.positionMs, props.durationMs);
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', width: '100%' } },
    h(
      'div',
      {
        style: {
          display: 'flex',
          width: '100%',
          height: 6,
          borderRadius: 3,
          backgroundColor: props.theme.trackBar,
        },
      },
      h('div', {
        style: {
          display: 'flex',
          width: `${(ratio * 100).toFixed(2)}%`,
          height: 6,
          borderRadius: 3,
          backgroundColor: props.theme.accent,
        },
      }),
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          width: '100%',
          marginTop: 10,
          fontSize: 18,
          color: props.theme.muted,
        },
      },
      h('div', { style: { display: 'flex' } }, formatTime(props.positionMs)),
      h('div', { style: { display: 'flex' } }, formatTime(props.durationMs)),
    ),
  );
}

function footer(props: NowPlayingProps): Element {
  const left =
    props.bitrateWarning ??
    (props.requestedBy !== undefined ? `ekleyen ${props.requestedBy}` : '');
  return h(
    'div',
    {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        fontSize: 18,
        color: props.bitrateWarning !== undefined ? '#e8b339' : props.theme.muted,
      },
    },
    // İki yarı da kırpılabilir olmalı; aksi halde uzun uyarı metni
    // "sıradaki" satırının üstüne biner.
    h('div', { style: { ...CLAMP_ONE_LINE, flexShrink: 1, minWidth: 0 } }, left),
    props.nextUp !== undefined &&
      h(
        'div',
        {
          style: {
            ...CLAMP_ONE_LINE,
            flexShrink: 1,
            minWidth: 0,
            marginLeft: 24,
            color: props.theme.muted,
          },
        },
        `sıradaki: ${props.nextUp}`,
      ),
  );
}

/** Satori'ye verilecek kök eleman. */
export function nowPlayingElement(props: NowPlayingProps): Element {
  const uncertain = props.state === 'uncertain';
  return h(
    'div',
    {
      style: {
        display: 'flex',
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        padding: PAD,
        backgroundColor: props.theme.background,
        color: props.theme.foreground,
        fontFamily: 'CadenceSans',
        ...(uncertain
          ? { borderWidth: 3, borderStyle: 'solid', borderColor: '#e8b339' }
          : {}),
      },
    },
    artwork(props),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          marginLeft: 32,
          // Kapak + iç boşluklar düşülür; taşan metin ellipsis alır.
          width: CARD_WIDTH - ART - PAD * 2 - 32,
          height: ART,
        },
      },
      header(props),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', overflow: 'hidden' } },
        h(
          'div',
          {
            style: {
              ...CLAMP_ONE_LINE,
              fontSize: 42,
              fontWeight: 700,
              color: props.theme.foreground,
            },
          },
          props.title,
        ),
        h(
          'div',
          {
            style: {
              ...CLAMP_ONE_LINE,
              fontSize: 26,
              marginTop: 6,
              color: props.theme.muted,
            },
          },
          props.album !== undefined ? `${props.artist} · ${props.album}` : props.artist,
        ),
      ),
      progressBar(props),
      footer(props),
    ),
  );
}
