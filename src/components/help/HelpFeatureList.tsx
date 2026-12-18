import React, { useEffect } from 'react';
import { ChevronRight } from 'lucide-react';
import type { SuiteCommand } from '../../core/commands';
import { LIVE_FEATURES, MANUAL_PAGES, PENDING_FEATURES, wikiUrl } from '../../help/helpContent';
import type { HelpFeature } from '../../help/helpTypes';
import { publicUrl } from '../../help/publicAssets';
import { commandLabel } from '../../i18n/commandLabels';
import { useI18n } from '../../i18n/I18nContext';

interface HelpFeatureListProps {
  commands: readonly SuiteCommand[];
  /** The function a search named; it stands open and in view. */
  focusId: string | null;
  onWatchVideo: (videoId: string) => void;
}

/** One function of the list: its line, and what opens under it. */
const HelpFeatureEntry: React.FC<{
  feature: HelpFeature;
  commands: readonly SuiteCommand[];
  opened: boolean;
  onWatchVideo: (videoId: string) => void;
}> = ({ feature, commands, opened, onWatchVideo }) => {
  const { t, locale } = useI18n();
  // The registry knows the chord; a command without one names nothing here.
  const bound = (feature.commandIds ?? []).flatMap((id) => {
    const command = commands.find((entry) => entry.id === id);
    return command?.shortcut ? [command] : [];
  });
  const videoId = feature.video;

  return (
    <li
      id={`og-help-feature-${feature.id}`}
      className={opened ? 'og-help-feature is-hit' : 'og-help-feature'}
    >
      <details open={opened || undefined}>
        <summary className="og-help-feature-summary">
          <ChevronRight size={14} className="og-help-chevron" aria-hidden="true" />
          <span className="og-help-feature-title">{feature.title[locale]}</span>
          {videoId && <span className="og-help-feature-badge">{t('help.kind.video')}</span>}
        </summary>
        <div className="og-help-feature-body">
          <p>{feature.summary[locale]}</p>
          {feature.status === 'live' && (
            <p className="og-help-feature-where">
              <span className="og-help-feature-label">{t('help.ref.where')}</span>
              {feature.where[locale]}
            </p>
          )}
          {bound.length > 0 && (
            <ul className="og-help-feature-keys" aria-label={t('help.ref.keys')}>
              {bound.map((command) => (
                <li key={command.id}>
                  <span>{commandLabel(command, t)}</span>
                  <span className="og-kbd">{command.shortcut}</span>
                </li>
              ))}
            </ul>
          )}
          {feature.steps && (
            <>
              <h4 className="og-help-minor-head">{t('help.ref.steps')}</h4>
              <ol className="og-help-steps">
                {feature.steps.map((step, index) => (
                  <li key={index}>
                    <span>{step[locale]}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          <div className="og-help-feature-links">
            {feature.status === 'live' ? (
              <a
                href={`${publicUrl(MANUAL_PAGES[locale])}#${feature.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('help.ref.manual')}
              </a>
            ) : (
              <a href={wikiUrl(feature.doc)} target="_blank" rel="noopener noreferrer">
                {t('help.ref.wiki')}
              </a>
            )}
            {videoId && (
              <button type="button" className="og-btn og-btn-xs" onClick={() => onWatchVideo(videoId)}>
                {t('help.ref.video')}
              </button>
            )}
          </div>
        </div>
      </details>
    </li>
  );
};

export const HelpFeatureList: React.FC<HelpFeatureListProps> = ({ commands, focusId, onWatchVideo }) => {
  const { t } = useI18n();

  // A search that named a function brings it into view; it may lie far down the list.
  useEffect(() => {
    if (focusId) {
      document.getElementById(`og-help-feature-${focusId}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [focusId]);

  return (
    <>
      <h3 className="og-popover-subhead og-help-first-head">{t('help.ref.title')}</h3>
      <ul className="og-help-feature-list">
        {LIVE_FEATURES.map((feature) => (
          <HelpFeatureEntry
            key={feature.id}
            feature={feature}
            commands={commands}
            opened={focusId === feature.id}
            onWatchVideo={onWatchVideo}
          />
        ))}
      </ul>

      {PENDING_FEATURES.length > 0 && (
        <>
          <h3 className="og-popover-subhead">{t('help.ref.pendingTitle')}</h3>
          <p className="og-popover-intro">{t('help.ref.pendingIntro')}</p>
          <ul className="og-help-feature-list og-help-feature-list-pending">
            {PENDING_FEATURES.map((feature) => (
              <HelpFeatureEntry
                key={feature.id}
                feature={feature}
                commands={commands}
                opened={focusId === feature.id}
                onWatchVideo={onWatchVideo}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
};
