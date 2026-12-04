"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import styles from "./demo-video.module.css";

function clock(seconds) {
  const value = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

export default function DemoVideo() {
  const player = useRef(null);
  const video = useRef(null);
  const toggle = useRef(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (started) toggle.current?.focus({ preventScroll: true });
  }, [started]);

  async function togglePlayback() {
    const media = video.current;
    setError("");
    if (!media.paused && !media.ended) {
      media.pause();
      return;
    }
    try {
      if (media.error) media.load();
      if (media.ended) media.currentTime = 0;
      await media.play();
    } catch {
      setError("Couldn’t play the walkthrough. Try again or open the video.");
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === player.current) await document.exitFullscreen();
      else if (player.current.requestFullscreen) await player.current.requestFullscreen();
      else video.current.webkitEnterFullscreen?.();
    } catch {
      setError("Fullscreen is unavailable in this browser.");
    }
  }

  const progress = duration > 0 ? (position / duration) * 100 : 0;

  return (
    <div ref={player} className={styles.player}>
      <video
        ref={video}
        className={styles.video}
        aria-label="WelthIQ product walkthrough"
        playsInline
        preload="none"
        onPlay={() => { setStarted(true); setPlaying(true); }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
        onError={() => setError("Couldn’t load the walkthrough. Try again or open the video.")}
      >
        <source src="/herovideo.mp4" type="video/mp4" />
      </video>

      {!started && (
        <div className={styles.cover}>
          <div className={styles.coverCopy}>
            <p>Product walkthrough</p>
            <strong>WelthIQ in action.</strong>
            <button type="button" className={styles.start} onClick={togglePlayback}>
              <Play size={17} fill="currentColor" aria-hidden="true" /> Play walkthrough
            </button>
          </div>
          <div className={styles.preview}>
            {/* Real dashboard capture with a disposable sample ledger. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/demo-dashboard-poster.jpg" alt="WelthIQ dashboard with a sample budget and recent transactions" width={1240} height={697} />
          </div>
        </div>
      )}

      {started && (
        <div className={styles.controls} role="group" aria-label="Walkthrough controls">
          <button ref={toggle} type="button" aria-label={playing ? "Pause" : position >= duration && duration > 0 ? "Replay" : "Play"} onClick={togglePlayback}>
            {playing ? <Pause size={17} fill="currentColor" /> : position >= duration && duration > 0 ? <RotateCcw size={17} /> : <Play size={17} fill="currentColor" />}
          </button>
          <span className={styles.time} aria-hidden="true">{clock(position)}</span>
          <input
            className={styles.scrubber}
            aria-label="Seek through walkthrough"
            aria-valuetext={`${clock(position)} of ${clock(duration)}`}
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(position, duration)}
            disabled={!duration}
            style={{ "--progress": progress + "%" }}
            onChange={(event) => {
              const time = Number(event.target.value);
              video.current.currentTime = time;
              setPosition(time);
            }}
          />
          <span className={styles.time} aria-hidden="true">{clock(duration)}</span>
          <button type="button" aria-label={muted ? "Unmute" : "Mute"} onClick={() => { video.current.muted = !video.current.muted; }}>
            {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
          <button type="button" aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFullscreen}>
            {fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      )}

      {error && <p className={styles.error} role="status">{error} <a href="/herovideo.mp4">Open video</a></p>}
      <noscript><a className={styles.direct} href="/herovideo.mp4">Open the walkthrough video</a></noscript>
    </div>
  );
}
