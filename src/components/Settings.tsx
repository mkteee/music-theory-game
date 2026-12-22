import { useEffect, useState } from 'react';
import { decodeProgress, type Progress } from '../game/progress';
import { isStorageProtected } from '../game/protectStorage';
import { prepareReminder, pushSupported, subscribe } from '../reminder/push';

const SECRETS_URL = 'https://github.com/mkteee/music-theory-game/settings/secrets/actions';

interface Props {
  progress: Progress;
  onImport: (progress: Progress) => void;
  onExit: () => void;
}

export function Settings({ progress, onImport, onExit }: Props) {
  return (
    <section className="card settings">
      <button type="button" className="back" onClick={onExit}>
        ← Topics
      </button>
      <ReminderSettings />
      <ExportProgress progress={progress} />
      <ImportProgress current={progress} onImport={onImport} />
    </section>
  );
}

/** Read-only text with a copy button. The text stays selectable in case copying is blocked. */
function CopyBox({ label, text }: { label: string; text: string }) {
  const [status, setStatus] = useState('');
  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => { setStatus('Copied.'); },
      () => { setStatus('Copying was blocked. Select the text and copy it by hand.'); },
    );
  };
  return (
    <>
      <textarea readOnly aria-label={label} value={text} rows={4} />
      <div className="row">
        <button type="button" onClick={copy}>
          Copy {label.toLowerCase()}
        </button>
        <span className="muted" role="status">{status}</span>
      </div>
    </>
  );
}

function ReminderSettings() {
  const supported = pushSupported();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supported) return;
    prepareReminder().then(
      (ready) => {
        setRegistration(ready.registration);
        setSubscription(ready.subscription);
      },
      () => { setError('Reminders could not be prepared. Close the app, open it again and retry.'); },
    );
  }, [supported]);

  const turnOn = () => {
    if (!registration) return;
    setError('');
    subscribe(registration).then(setSubscription, () => {
      setError(
        Notification.permission === 'denied'
          ? 'Notifications are blocked. Allow them for Techno Theory in the iPhone settings, then try again.'
          : 'Turning on reminders failed. Check your connection and try again.',
      );
    });
  };

  const turnOff = () => {
    subscription?.unsubscribe().then(
      () => { setSubscription(null); },
      () => { setError('Turning off reminders failed. Please try again.'); },
    );
  };

  return (
    <div>
      <h2>Daily reminder</h2>
      <p className="muted">A notification every evening around 22:00. If you already trained that day, it says so.</p>
      {!supported && (
        <p>
          Not available here. On the iPhone, open the site in Safari, choose Share → Add to Home Screen, and open the
          app from its icon.
        </p>
      )}
      {supported && !subscription && (
        <button type="button" className="primary" onClick={turnOn} disabled={!registration}>
          Turn on reminders
        </button>
      )}
      {subscription && (
        <>
          <p>
            <strong>Allowed on this device.</strong> To start the reminders, save this text as the GitHub secret{' '}
            <code>PUSH_SUBSCRIPTION</code> (
            <a href={SECRETS_URL} target="_blank" rel="noreferrer">
              open secrets
            </a>
            ). Treat it like a password.
          </p>
          <CopyBox label="Subscription" text={JSON.stringify(subscription)} />
          <button type="button" onClick={turnOff}>
            Turn off reminders
          </button>
          <p className="muted">After turning them off, also delete the GitHub secret.</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function ExportProgress({ progress }: { progress: Progress }) {
  const [isProtected, setIsProtected] = useState<boolean | null>(null);
  useEffect(() => { void isStorageProtected().then(setIsProtected); }, []);

  return (
    <div>
      <h2>Export progress</h2>
      <p className="muted">
        Your progress is only stored in this app. Copy it somewhere safe before you delete the icon or switch phones.
      </p>
      {isProtected !== null && (
        <p className="muted">
          Automatic cleanup:{' '}
          {isProtected ? 'this device has agreed to keep your progress.' : 'not protected, so export a copy now and then.'}
        </p>
      )}
      <CopyBox label="Progress" text={JSON.stringify(progress)} />
    </div>
  );
}

function ImportProgress({ current, onImport }: { current: Progress; onImport: (progress: Progress) => void }) {
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  const imported = decodeProgress(text);

  return (
    <div>
      <h2>Import progress</h2>
      <textarea
        aria-label="Progress to import"
        placeholder="Paste exported progress here"
        value={text}
        rows={4}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          setDone(false);
        }}
      />
      {text.trim() !== '' && !imported && <p role="alert">This is not a valid export. Copy the whole text again.</p>}
      {imported && !done && (
        <>
          <p>
            This replaces your current {current.xp} XP with {imported.xp} XP.
          </p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              onImport(imported);
              setDone(true);
            }}
          >
            Replace progress
          </button>
        </>
      )}
      {done && <p role="status">Progress imported.</p>}
    </div>
  );
}
