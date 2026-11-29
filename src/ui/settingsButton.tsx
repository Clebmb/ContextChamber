/**
 * settingsButton — the chip at the far right: what this build is, and whether a
 * newer one exists.
 *
 * Two buttons and an honest line of text. CHECK is a read of GitHub and works
 * anywhere; INSTALL is only offered when there is something to install, and it
 * asks the local server, because a page cannot rewrite the folder it was served
 * from. Every outcome — no releases yet, no git checkout, a checkout with local
 * changes — is printed as text rather than silently doing nothing.
 */

import { useState } from 'react';
import { intToCss, type UiColors } from '../kit';
import { box, type ShellLayout } from '../app/layout';
import { REPO, REPO_URL, VERSION } from '../app/version';
import { applyUpdate, checkForUpdates, type ApplyResult, type UpdateCheck } from '../app/update';
import { typeStyle } from './type';

/** Three sliders in a 13×11 box: a settings mark that needs no font glyph. */
function Sliders() {
  return (
    <svg width="13" height="11" viewBox="0 0 13 11" aria-hidden="true" focusable="false">
      {[
        { y: 1.5, knob: 4 },
        { y: 5.5, knob: 9 },
        { y: 9.5, knob: 6 },
      ].map((line) => (
        <g key={line.y}>
          <line x1="0" y1={line.y} x2="13" y2={line.y} stroke="currentColor" strokeWidth="1" />
          <circle cx={line.knob} cy={line.y} r="1.9" fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}

export function SettingsButton({
  layout,
  colors,
  open,
  onToggle,
}: {
  layout: ShellLayout;
  colors: UiColors;
  open: boolean;
  onToggle: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<UpdateCheck | null>(null);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<ApplyResult | null>(null);

  const runCheck = async (): Promise<void> => {
    if (checking) return;
    setChecking(true);
    setResult(null);
    const answer = await checkForUpdates();
    setCheck(answer);
    setChecking(false);
  };

  const runInstall = async (): Promise<void> => {
    if (applying) return;
    setApplying(true);
    const answer = await applyUpdate();
    setResult(answer);
    setApplying(false);
  };

  const tone =
    check?.kind === 'available'
      ? intToCss(colors.ward)
      : check?.kind === 'missing' || check?.kind === 'unreachable'
        ? intToCss(colors.ooze)
        : intToCss(colors.textDim);

  return (
    <div style={{ position: 'absolute', ...box(layout.settingsChip), zIndex: open ? 40 : 5 }}>
      <button
        type="button"
        className="press"
        onClick={onToggle}
        title={`Settings · ContextChamber v${VERSION}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Settings and updates"
        style={{
          left: 0,
          top: 0,
          width: layout.settingsChip.width,
          height: layout.settingsChip.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: intToCss(colors.textPrimary),
        }}
      >
        <Sliders />
      </button>

      {open ? (
        <div className="menu updateMenu" role="dialog" aria-label="Settings">
          <div className="menuHead" style={typeStyle('sectionLabel', colors)}>
            {`CONTEXTCHAMBER · v${VERSION}`}
          </div>

          <button
            type="button"
            className="menuRow"
            onClick={() => void runCheck()}
            disabled={checking}
            title={`Ask GitHub about ${REPO}`}
          >
            <span>{checking ? 'CHECKING …' : 'CHECK FOR UPDATES'}</span>
          </button>

          {check ? (
            <div className="updateNote" style={{ color: tone }}>
              {check.message}
            </div>
          ) : null}

          {check?.kind === 'available' ? (
            <button
              type="button"
              className="menuRow"
              onClick={() => void runInstall()}
              disabled={applying}
              title="Pull the newest commit into this folder, if this is a checkout"
            >
              <span>{applying ? 'INSTALLING …' : `INSTALL v${check.version}`}</span>
            </button>
          ) : null}

          {result ? (
            <div className="updateNote" style={{ color: result.kind === 'done' ? intToCss(colors.textGreen) : intToCss(colors.ooze) }}>
              {result.message}
              {result.log.slice(0, 3).map((line, index) => (
                <div key={index} className="updateLog">
                  {line}
                </div>
              ))}
            </div>
          ) : null}

          <div className="updateFoot">
            <button
              type="button"
              className="menuRow"
              onClick={() => window.open(REPO_URL, '_blank', 'noopener,noreferrer')}
              title={REPO_URL}
            >
              <span>OPEN {REPO}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
