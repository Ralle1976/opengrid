import React from 'react';
import { Play } from 'lucide-react';
import { HELP_VIDEOS, formatDuration, trackOf } from '../../help/helpVideos';
import { publicUrl } from '../../help/publicAssets';
import { useI18n } from '../../i18n/I18nContext';

interface HelpVideosTabProps {
  /** The walkthrough that stands open with its player; null when none does. */
  playingId: string | null;
  onPlay: (videoId: string | null) => void;
}

export const HelpVideosTab: React.FC<HelpVideosTabProps> = ({ playingId, onPlay }) => {
  const { t, locale } = useI18n();

  return (
    <>
      <p className="og-popover-intro og-help-first-head">{t('help.videos.intro')}</p>
      <ul className="og-help-video-list">
        {HELP_VIDEOS.map((video) => {
          const track = trackOf(video.id);
          const open = Boolean(track) && playingId === video.id;
          return (
            <li key={video.id} className={open ? 'og-help-video is-open' : 'og-help-video'}>
              <button
                type="button"
                className="og-help-video-row"
                aria-expanded={open}
                aria-controls={track ? `og-help-player-${video.id}` : undefined}
                disabled={!track}
                onClick={() => onPlay(open ? null : video.id)}
              >
                {track ? (
                  <img
                    className="og-help-video-thumb"
                    src={publicUrl(track.poster)}
                    alt=""
                    width={128}
                    height={72}
                    loading="lazy"
                  />
                ) : (
                  <span className="og-help-video-thumb is-missing" aria-hidden="true" />
                )}
                <span className="og-help-video-text">
                  <span className="og-help-video-title">
                    {video.number}. {video.title[locale]}
                  </span>
                  <span className="og-help-video-summary">
                    {track ? video.summary[locale] : t('help.videos.missing')}
                  </span>
                </span>
                {track && (
                  <span className="og-help-video-meta">
                    <span>{formatDuration(track.duration)}</span>
                    <Play size={14} aria-hidden="true" />
                  </span>
                )}
              </button>

              {track && open && (
                <div className="og-help-player-wrap">
                  <video
                    id={`og-help-player-${video.id}`}
                    className="og-help-player"
                    controls
                    autoPlay
                    muted
                    playsInline
                    poster={publicUrl(track.poster)}
                    aria-label={video.title[locale]}
                  >
                    <source src={`${publicUrl(track.file)}.webm`} type="video/webm" />
                    <source src={`${publicUrl(track.file)}.mp4`} type="video/mp4" />
                    {/* The walkthroughs are silent; the captions carry what they say. */}
                    <track
                      kind="captions"
                      src={publicUrl(track.captions[locale])}
                      srcLang={locale}
                      label={locale === 'de' ? 'Deutsch' : 'English'}
                      default
                    />
                  </video>
                </div>
              )}

              {/* The same passages as the captions, to read without playing. */}
              {track && (
                <details className="og-help-video-steps">
                  <summary>{t('help.videos.steps')}</summary>
                  <ol className="og-help-steps">
                    {track.steps.map((step) => (
                      <li key={step.at}>
                        <time className="og-help-step-time">{formatDuration(step.at)}</time>
                        <span>{step[locale]}</span>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
};
