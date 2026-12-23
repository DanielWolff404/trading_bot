import baseline from "@/research-baseline.json";
import {MarketAssessment} from "./MarketAssessment";
import {AdaptiveLearning} from "./AdaptiveLearning";
import {KnowledgeAssessment} from "./KnowledgeAssessment";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GrokUsageDetails } from "@/components/GrokSettings";
import { panel, control } from "../MarketWorkspace";
import { request, Field, Citation, button, muted, type ProgressData } from "./shared";

const kinds = [
  ["transcript", "Transcript"],
  ["document", "PDF, TXT or Markdown"], ["notes", "Trading notes"],
] as const;
function ImportForm() {
  const client = useQueryClient();
  const [kind, setKind] = useState("transcript");
  const upload = useMutation({
    mutationFn: (form: FormData) => request(form),
    onSettled: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  return <form className="mt-3 grid gap-4" onSubmit={(event) => {
    event.preventDefault();
    upload.mutate(new FormData(event.currentTarget));
  }}>
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Source type"><select className={control} name="kind" value={kind} onChange={(event) => {
        setKind(event.target.value); upload.reset();
      }}>{kinds.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Title"><input className={control} name="title" maxLength={200} /></Field>
      <Field label="Source URL (optional)"><input className={control} name="url" type="url" maxLength={1000} /></Field>
    </div>
    <Field label={kind === "transcript" ? "Paste transcript with timestamps where available" : "Paste source text"}>
      <textarea className={control} rows={5} name="text" maxLength={300_000} />
    </Field>
    <Field label="Or upload a file"><input className={control} type="file" name="file"
      accept={kind === "transcript" ? ".txt,.md,.markdown,.vtt,.srt" : ".pdf,.txt,.md,.markdown"} /></Field>
    <label className="flex items-start gap-2 text-sm"><input name="authorized" value="yes" type="checkbox" required className="mt-1" />
      I have permission to import this material and submit its text to xAI for analysis.
    </label>
    <div><button className={button} disabled={upload.isPending}>{upload.isPending ? "Importing…" : "Import source"}</button></div>
    {upload.isError && <p role="alert" className="text-sm text-amber-300">{upload.error.message}</p>}
    {upload.isSuccess && <p role="status" className="text-sm text-emerald-300">Source saved.</p>}
  </form>;
}

function YouTubeStatus({ status }: { status: ProgressData["youtube"] }) {
  const client = useQueryClient();
  const verify = useMutation({
    mutationFn: () => request({ action: "verifyYouTube" }),
    onSettled: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  return <section className={panel}>
    <h2 className="font-semibold">YouTube API connection</h2>
    <p className={muted}>{status.connection}</p>
    <p className={muted}>API quota usage · {status.units} estimated units requested by GHØST Trading on {status.day} (Pacific Time)</p>
    <button className={`${button} mt-2`} disabled={verify.isPending} onClick={() => verify.mutate()}>
      {verify.isPending ? "Checking…" : "Verify YouTube connection"}
    </button>
    {verify.isError && <p role="alert" className="text-sm text-amber-300">{verify.error.message}</p>}
  </section>;
}

type Source = ProgressData["sources"][number];

const lessonStates = {
  awaiting: "Missing transcript", ready: "Ready", queued: "Queued", processing: "Analyzing",
  failed: "Failed", studied: "Completed",
} as const;

function lessonState(source: Source): keyof typeof lessonStates {
  if (!source.totalSections) return "awaiting";
  if (source.status === "studied" && source.cursor === source.totalSections) return "studied";
  if (source.status === "queued" || source.status === "processing" || source.status === "failed") return source.status;
  return "ready";
}

function lessonFraction(source: Source) {
  return source.totalSections ? Math.min(source.completedSections, source.totalSections) / source.totalSections : 0;
}

const timeLabel = (value: Date | null) => value ? new Date(value).toLocaleString() : "—";

function Progress({ value, label }: { value: number; label: string }) {
  return <progress aria-label={label} value={value} max={100}
    className="block h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-slate-800 [&::-webkit-progress-value]:bg-emerald-500 [&::-moz-progress-bar]:bg-emerald-500" />;
}

const importStates: Record<string, string> = {
  pending: "Pending", importing: "Importing", processing: "Processing", completed: "Completed",
  failed: "Failed", unavailable: "Transcript unavailable",
};

function transcriptUrl(kind: "video" | "playlist", id: string, format: string) {
  return `/api/learning?${new URLSearchParams({ kind, id, format })}`;
}

function ExportTranscripts({ kind, id }: { kind: "video" | "playlist"; id: string }) {
  return <div className="flex flex-wrap gap-2">
    {["txt", "json"].map((format) => <a key={format} className={button} href={transcriptUrl(kind, id, format)}>
      Export {format.toUpperCase()}
    </a>)}
  </div>;
}

function TranscriptPreview({ id }: { id: string }) {
  const preview = useQuery({ queryKey: ["transcript-preview", id], queryFn: async () => {
    const response = await fetch(transcriptUrl("video", id, "preview"));
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    return data.text as string;
  } });
  return <p className={`${muted} mt-2 max-h-48 overflow-auto whitespace-pre-wrap`}>
    {preview.isPending ? "Loading transcript…" : preview.isError ? preview.error.message : preview.data}
  </p>;
}

function BulkTranscriptUpload({ sources, authorized }: { sources: ProgressData["sources"]; authorized: boolean }) {
  const client = useQueryClient();
  const upload = useMutation({
    mutationFn: (form: FormData) => request<{ imported: number }>(form),
    onSuccess: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  return <details className="rounded-lg border border-slate-800 p-3">
    <summary className="cursor-pointer">Upload Missing Transcripts</summary>
    <form className="mt-3 grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      if (!authorized) return;
      const form = new FormData(event.currentTarget);
      form.set("kind", "bulkTranscripts");
      form.set("authorized", "yes");
      upload.mutate(form);
    }}>
      {sources.length > 0 && <p className={muted}>Choose a file for each lesson you want to import.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {sources.map(({ id, title }) => <Field key={id} label={title}>
          <input className={control} name={`transcript:${id}`} type="file" accept=".txt,.md,.markdown,.vtt,.srt" />
        </Field>)}
      </div>
      {sources.length > 0 && <div><button className={button} disabled={!authorized || upload.isPending}>Upload Selected Transcripts</button></div>}
      {upload.isError && <p role="alert" className="text-sm text-amber-300">{upload.error.message}</p>}
      {upload.isSuccess && <p role="status" className="text-sm text-emerald-300">{upload.data.imported} transcripts queued for analysis.</p>}
    </form>
  </details>;
}

function YouTubeImporter({ data }: { data: ProgressData }) {
  const { playlists, videos, jobs, transcripts } = data.imports;
  const missing = data.sources.filter(({ status, kind }) => status === "awaiting" && ["video", "transcript"].includes(kind));
  const [kind, setKind] = useState<"video" | "playlist">("playlist");
  const [authorized, setAuthorized] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState("");
  const client = useQueryClient();
  const command = useMutation({
    mutationFn: (body: object) => request(body),
    onSettled: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  const videoById = new Map(videos.map((video) => [video.id, video]));
  const sourceById = new Map(data.sources.map((source) => [source.id, source]));
  const sourceByVideo = new Map(data.sources.flatMap((source) => source.youtubeId ? [[source.youtubeId, source] as const] : []));
  const transcriptById = new Map(transcripts.map((transcript) => [transcript.videoId, transcript]));
  const transcriptAvailable = (id: string) => {
    const sourceId = videoById.get(id)?.sourceId;
    return transcriptById.has(id) || Boolean((sourceId ? sourceById.get(sourceId) : sourceByVideo.get(id))?.totalSections);
  };
  const playlistById = new Map(playlists.map((playlist) => [playlist.id, playlist]));
  const jobById = new Map(jobs.map((job) => [`${job.kind}:${job.target}`, job]));
  const videoStatus = (id: string) => transcriptAvailable(id) ? "completed" :
    jobById.get(`video:${id}`)?.status ?? "pending";
  const videoAction = (id: string) => command.mutate({ action: "queueYouTube", url: `https://www.youtube.com/watch?v=${id}`, kind: "video", authorized });
  const listed = new Set(playlists.flatMap((playlist) => playlist.entries.map(({ id }) => id)));
  const standalone = [...new Set([...videos.map(({ id }) => id),
    ...jobs.filter((job) => job.kind === "video").map(({ target }) => target)])].filter((id) => !listed.has(id));
  function renderVideo(id: string, key: string, position?: number) {
    const video = videoById.get(id);
    const job = jobById.get(`video:${id}`);
    const state = videoStatus(id);
    const title = video?.title ?? sourceByVideo.get(id)?.title ?? id;
    if ((status && state !== status) || !`${title} ${id} ${video?.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())) return null;
    const url = `https://www.youtube.com/watch?v=${id}`;
    const thumbnails = video?.thumbnails as Record<string, { url: string }> | undefined;
    const thumbnail = thumbnails?.medium?.url ?? thumbnails?.default?.url;
    const track = transcriptById.get(id);
    return <article key={key} className="grid gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- YouTube supplies a display-size thumbnail. */}
        {thumbnail && <img src={thumbnail} alt="" width={128} height={72} loading="lazy" referrerPolicy="no-referrer" className="aspect-video w-24 rounded object-cover sm:w-32" />}
        <div className="min-w-0">
          <h4 className="break-words font-medium"><Citation title={position === undefined ? title : `${position + 1}. ${title}`} url={url} /></h4>
          <p className={muted}>{importStates[state]}{video?.duration && ` · ${video.duration.replace(/^P(?:T)?/, "").toLowerCase()}`}
            {track && ` · ${track.language === "und" ? "Provided transcript" : `${track.language} · ${track.automatic ? "Automatic captions" : "Manual captions"}`}`}</p>
        </div>
      </div>
      {job?.error && state !== "completed" && <p className="text-sm text-amber-300">{job.error}</p>}
      {video?.description && <details className={muted}><summary className="cursor-pointer">Description</summary>
        <p className="mt-2 whitespace-pre-wrap">{video.description}</p></details>}
      {state === "completed" ? <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => setPreview(preview === key ? "" : key)} aria-expanded={preview === key}>Transcript preview</button>
        <ExportTranscripts kind="video" id={id} />
      </div> : (!job || ["failed", "unavailable"].includes(state)) &&
        <div><button className={button} disabled={!authorized || command.isPending} onClick={() => videoAction(id)}>
          {job ? "Retry Transcript" : "Extract Transcript"}</button></div>}
      {preview === key && state === "completed" && <TranscriptPreview id={id} />}
    </article>;
  }
  return <section className={`${panel} grid gap-4`}>
    <h2 className="font-semibold">YouTube transcript importer</h2>
    <form className="grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      command.mutate({ action: "queueYouTube", kind, authorized, url: form.get("url") });
    }}>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <Field label="Source type"><select className={control} value={kind} onChange={(event) => setKind(event.target.value === "video" ? "video" : "playlist")}>
          <option value="playlist">YouTube playlist</option><option value="video">YouTube video</option>
        </select></Field>
        <Field label={kind === "playlist" ? "YouTube playlist URL" : "YouTube video URL"}>
          <input className={control} name="url" type="url" required maxLength={1000} />
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={authorized}
        onChange={(event) => setAuthorized(event.target.checked)} className="mt-1" />
        I authorize caption retrieval and automatic analysis of imported transcripts by xAI.
      </label>
      <div><button className={button} disabled={!authorized || command.isPending}>{kind === "playlist" ? "Import Playlist" : "Import Video and Transcript"}</button></div>
    </form>
    {command.isError && <p role="alert" className="text-sm text-amber-300">{command.error.message}</p>}
    {command.isSuccess && <p role="status" className="text-sm text-emerald-300">Request queued.</p>}
    {missing.length > 0 && <div><button className={button}
      disabled={!authorized || command.isPending || !missing.some(({ youtubeId }) => youtubeId)}
      onClick={() => command.mutate({ action: "importAllMissingTranscripts", authorized })}>
      Import All Missing Transcripts
    </button></div>}
    {(missing.length > 0 || authorized) && <BulkTranscriptUpload sources={missing} authorized={authorized} />}
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Search videos"><input className={control} type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></Field>
      <Field label="Import status"><select className={control} value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(importStates).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></Field>
    </div>
    {jobs.filter((job) => job.kind === "playlist").map((job) => {
      const playlist = playlistById.get(job.target);
      const entries = playlist?.entries ?? [];
      const ids = [...new Set(entries.map(({ id }) => id))];
      const finished = ids.filter((id) => ["completed", "failed", "unavailable"].includes(videoStatus(id))).length;
      const available = ids.filter(transcriptAvailable).length;
      const url = `https://www.youtube.com/playlist?list=${job.target}`;
      const extract = (retry: boolean) => command.mutate({ action: "extractPlaylist", id: job.target, retry, authorized });
      return <section className="grid gap-3 rounded-lg border border-slate-800 p-4" key={job.target}>
        <h3 className="font-semibold"><Citation title={playlist?.title ?? job.target} url={url} /></h3>
        <p className={muted}>Playlist metadata · {importStates[job.status]}{job.total > 0 && ` · ${job.progress}/${job.total}`}</p>
        <Progress value={job.status === "completed" ? 100 : job.total ? Math.min(99, 100 * job.progress / job.total) : 0} label="Playlist metadata progress" />
        {job.error && <p className="text-sm text-amber-300">{job.error}</p>}
        {job.status === "failed" && <div><button className={button} disabled={!authorized || command.isPending}
          onClick={() => command.mutate({ action: "queueYouTube", kind: "playlist", url, authorized })}>Retry Playlist Import</button></div>}
        {playlist?.description && <p className={`${muted} whitespace-pre-wrap`}>{playlist.description}</p>}
        {playlist && <><div className="flex flex-wrap gap-2">
          <button className={button} disabled={!authorized || command.isPending || !ids.some((id) => !jobById.has(`video:${id}`) && !transcriptAvailable(id))}
            onClick={() => extract(false)}>Extract All Transcripts</button>
          <button className={button} disabled={!authorized || command.isPending || !ids.some((id) => videoStatus(id) === "failed")}
            onClick={() => extract(true)}>Retry Failed Imports</button>
          {available > 0 && <ExportTranscripts kind="playlist" id={job.target} />}
        </div>
        <p className={muted}>{finished}/{ids.length} videos processed · {available} transcripts available</p>
        <Progress value={ids.length ? 100 * finished / ids.length : 0} label="Playlist transcript progress" />
        <div className="grid gap-3 xl:grid-cols-2">{entries.map(({ id, position }, index) => renderVideo(id, `${job.target}:${index}`, position))}</div>
        </>}
      </section>;
    })}
    {standalone.length > 0 && <div className="grid gap-3 xl:grid-cols-2">{standalone.map((id) => renderVideo(id, id))}</div>}
  </section>;
}

function TranscriptImport({ source }: { source: Source }) {
  const client = useQueryClient();
  const upload = useMutation({
    mutationFn: (form: FormData) => request<{ transcriptAvailable: boolean }>(form),
    onSettled: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  return <details className="mt-3">
    <summary className="cursor-pointer text-sm text-emerald-300">Import Transcript</summary>
    <form className="mt-3 grid gap-2" onSubmit={(event) => {
      event.preventDefault();
      upload.mutate(new FormData(event.currentTarget));
    }}>
      <input type="hidden" name="kind" value="video" />
      <input type="hidden" name="sourceId" value={source.id} />
      <Field label="Paste transcript with timestamps where available">
        <textarea className={control} name="text" rows={4} maxLength={300_000} />
      </Field>
      <Field label="Or upload a transcript"><input className={control} type="file" name="file" accept=".txt,.md,.markdown,.vtt,.srt" /></Field>
      <label className="flex items-start gap-2 text-sm"><input name="authorized" value="yes" type="checkbox" required className="mt-1" />
        I have permission to import this transcript and submit it to xAI.
      </label>
      <div><button className={button} disabled={upload.isPending}>
        {upload.isPending ? "Importing…" : "Save transcript"}
      </button></div>
      {upload.isError && <p role="alert" className="text-sm text-amber-300">{upload.error.message}</p>}
      {upload.data?.transcriptAvailable === false && <p role="status" className={muted}>Automatic retrieval unavailable. Paste or upload a transcript.</p>}
    </form>
  </details>;
}

function LessonCard({ source, submit, pending }: {
  source: Source; submit: (action: object) => void; pending: boolean;
}) {
  const state = lessonState(source);
  const completed = state === "studied";
  const percent = completed ? 100 : Math.min(99, Math.floor(100 * lessonFraction(source)));
  const metadata = source.metadata as {
    duration?: string; thumbnails?: Record<string, { url: string }>;
  } | null;
  const thumbnails = metadata?.thumbnails;
  const thumbnail = thumbnails?.medium?.url ?? thumbnails?.default?.url ??
    (source.youtubeId && /^[\w-]{11}$/.test(source.youtubeId) ? `https://i.ytimg.com/vi/${source.youtubeId}/mqdefault.jpg` : null);
  const duration = metadata?.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return <article className="min-w-0 rounded-lg border border-slate-800 bg-slate-950/50 p-4">
    <div className="flex items-start gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- YouTube provides the thumbnail at display size. */}
      {thumbnail && <img src={thumbnail} alt="" width={128} height={72} loading="lazy" referrerPolicy="no-referrer"
        className="aspect-video w-24 shrink-0 rounded bg-slate-800 object-cover sm:w-32" />}
      <div className="min-w-0">
        <h3 className="break-words font-semibold">{source.title}</h3>
        <p className={muted}>{duration ? duration.slice(1).map(Number).map((part) => part || 0)
          .slice(duration[1] ? 0 : 1).map((part, index) => index ? String(part).padStart(2, "0") : part).join(":") : source.youtubeId ? "Duration unavailable" : ""}</p>
        {source.url && <Citation title={source.url} url={source.url} />}
      </div>
    </div>
    <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className={`rounded px-2 py-1 font-medium ${completed ? "bg-emerald-950 text-emerald-300" :
        state === "failed" ? "bg-red-950 text-red-300" : "bg-slate-800 text-slate-200"}`}>{lessonStates[state]}</span>
      <span role="status" className="font-mono text-slate-300">{percent}% · {source.completedSections}/{source.totalSections} sections complete</span>
    </div>
    <Progress value={percent} label={`${source.title} analysis progress`} />
    <p className={`mt-2 ${muted}`}>{source.totalSections ? "Transcript available" :
      "Transcript missing · Paste or upload a transcript"}</p>
    {source.totalSections > 0 && ["video", "transcript"].includes(source.kind) &&
      <a className="text-sm text-emerald-300 underline" href={`/api/learning?transcriptSource=${encodeURIComponent(source.id)}`}>Download transcript</a>}
    {source.error && <p className="mt-1 text-sm text-amber-300">{source.error}</p>}
    {state === "awaiting" && <TranscriptImport source={source} />}
    {(state === "ready" || state === "failed") && <button className={`${button} mt-3`} disabled={pending}
      onClick={() => submit({ action: state === "failed" ? "retryLearning" : "learn", id: source.id })}>
      {state === "failed" ? "Resume Analysis" : "Analyze Lesson"}
    </button>}
    <details className="mt-3">
      <summary className="cursor-pointer text-sm text-emerald-300">Analysis timing</summary>
      <dl className={`my-2 grid gap-1 ${muted}`}>
        <div><dt className="inline">Analysis started </dt><dd className="inline">{timeLabel(source.analysisStartedAt)}</dd></div>
        <div><dt className="inline">Analysis completed </dt><dd className="inline">{timeLabel(source.analysisCompletedAt)}</dd></div>
      </dl>
    </details>
  </article>;
}

function Sources({ data }: { data: ProgressData }) {
  const { sources, queue } = data;
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [notification, setNotification] = useState("");
  const completed = useRef<Set<string> | undefined>(undefined);
  const command = useMutation({
    mutationFn: (action: object) => request(action),
    onSettled: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  useEffect(() => {
    const saved = sources.filter((source) => lessonState(source) === "studied");
    const previous = completed.current;
    completed.current = new Set(saved.map(({ id }) => id));
    const newlySaved = previous ? saved.filter(({ id }) => !previous.has(id)) : [];
    if (newlySaved.length) setNotification(`Analysis completed · ${newlySaved.map(({ title }) => title).join(", ")}`);
  }, [sources]);

  const byId = new Map(sources.map((source) => [source.id, source]));
  const shown = new Set<string>();
  const unique = (lesson: Source) => {
    const key = lesson.youtubeId ?? lesson.url ?? lesson.id;
    if (shown.has(key)) return false;
    shown.add(key);
    return true;
  };
  const groups = sources.filter((source) => source.kind === "playlist" && unique(source));
  const playlists = groups.map((playlist) => ({
    id: playlist.id, title: playlist.title, source: playlist,
    lessons: (Array.isArray(playlist.playlistLessons)
      ? playlist.playlistLessons.flatMap((id) => typeof id === "string" && byId.has(id) ? [byId.get(id)!] : [])
      : sources.filter((lesson) => lesson.parentUrl === playlist.url)),
  }));
  for (const playlist of playlists) playlist.lessons.forEach(unique);
  const other = sources.filter((source) => source.kind !== "playlist" && unique(source));
  const allGroups = [...playlists, ...(other.length ? [{ id: "other", title: "Other sources", source: null, lessons: other }] : [])];
  const remaining = sources.reduce((total, item) => total + Math.max(0, item.totalSections - item.completedSections), 0);
  const blocked = queue.until && new Date(queue.until).getTime() > Date.now();
  const logs = data.analysisLogs;
  return <section className={`${panel} grid gap-4`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Learning progress</h2>
      <button type="button" className={button} onClick={() => {
        window.history.pushState(null, "", "/?page=settings#grok-settings");
        window.dispatchEvent(new PopStateEvent("popstate"));
      }}>Edit Limits</button>
    </div>
    {baseline.closed && <p className={muted}>Research closed · Paid analysis and background workers are disabled.</p>}
    <GrokUsageDetails usage={data.grokUsage} />
    <p className={muted}>{remaining.toLocaleString()} transcript sections remaining across imported sources</p>
    <div className="flex flex-wrap gap-2">
      <button className={button} disabled={baseline.closed || command.isPending || !sources.some((source) => lessonState(source) === "ready")}
        onClick={() => command.mutate({ action: "learnAll" })}>Analyze All Available Lessons</button>
      <button className={button} disabled={baseline.closed || command.isPending}
        onClick={() => command.mutate({ action: "setLearningPaused", paused: !queue.paused })}>{queue.paused ? "Resume Queue" : "Pause Queue"}</button>
      <button className={button} disabled={baseline.closed || command.isPending || !sources.some((source) => lessonState(source) === "failed")}
        onClick={() => command.mutate({ action: "retryLearning" })}>Retry Failed Analysis</button>
    </div>
    {!queue.paused && !blocked && <p className={muted}>Queue pause reason · None</p>}
    {(queue.paused || blocked) && <p role="status" className="text-sm text-amber-300">
      {queue.paused && "Queue paused manually. Any in-flight section batch can finish. "}
      {blocked && `Queue paused · ${queue.reason} Scheduled check by ${timeLabel(queue.until)}.`}
    </p>}
    {command.isError && <p role="alert" className="text-sm text-amber-300">{command.error.message}</p>}
    <div aria-live="polite" className="text-sm text-emerald-300">{notification}</div>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Search lessons"><input className={control} type="search" value={search}
        onChange={(event) => setSearch(event.target.value)} placeholder="Title or source URL" /></Field>
      <Field label="Analysis status"><select className={control} value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(lessonStates).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></Field>
    </div>
    <section className="grid gap-3 rounded-lg border border-slate-800 p-4" aria-labelledby="analysis-logs-heading">
      <h3 id="analysis-logs-heading" className="font-semibold">Analysis Logs</h3>
      {!logs.length ? <p className={muted}>Section attempts will appear here as the worker processes lessons.</p> :
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-950">
              <tr>{["Lesson", "Section", "Status", "Failures", "Reason", "Retry after"].map((label) =>
                <th scope="col" key={label} className="px-2 py-2">{label}</th>)}</tr>
            </thead>
            <tbody>{logs.map((log) => <tr key={`${log.sourceId}:${log.section}`} className="border-t border-slate-800">
              <td className="px-2 py-2">{byId.get(log.sourceId)?.title ?? "Lesson"}</td>
              <td className="px-2 py-2">{log.section}</td>
              <td className="px-2 py-2 capitalize">{log.status}</td>
              <td className="px-2 py-2">{log.failures}</td>
              <td className="px-2 py-2">{log.errorType ? <><span className="capitalize">{log.errorType.replace(/_/g, " ")}</span>
                {log.message && <p className={muted}>{log.message}</p>}</> : "—"}</td>
              <td className="px-2 py-2 whitespace-nowrap">{timeLabel(log.retryAt)}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
    {!allGroups.length && <p className={muted}>Import an educational source to get started.</p>}
    {allGroups.map(({ id, title, source, lessons }) => {
      const completed = lessons.filter((lesson) => lessonState(lesson) === "studied").length;
      const available = lessons.filter(({ totalSections }) => totalSections > 0).length;
      const count = (state: keyof typeof lessonStates) => lessons.filter((lesson) => lessonState(lesson) === state).length;
      const complete = lessons.length > 0 && completed === lessons.length;
      const progress = complete ? 100 : Math.min(99, Math.floor(100 * lessons.reduce((sum, lesson) => sum + lessonFraction(lesson), 0) / (lessons.length || 1)));
      const matching = lessons.filter((lesson) => (!filter || lessonState(lesson) === filter) &&
        `${lesson.title} ${lesson.url ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
      return <section key={id} className="grid gap-3 rounded-lg border border-slate-800 p-4">
        <h3 className="font-semibold">{title}</h3>
        {source && <Citation title="YouTube playlist" url={source.url} />}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Object.entries({ "Imported lessons": lessons.length, "Available transcripts": available,
            "Missing transcripts": lessons.length - available, "Queued lessons": count("queued"), "Analyzing lessons": count("processing"),
            "Completed lessons": completed, "Failed lessons": count("failed") }).map(([label, total]) =>
            <div key={label} className="rounded border border-slate-800 px-3 py-2"><dt className={muted}>{label}</dt>
              <dd className="mt-1 font-mono text-lg">{total}</dd></div>)}
        </dl>
        <p className="text-sm">Overall {source ? "course " : ""}completion · {progress}%</p>
        <Progress value={progress} label={`${title} completion`} />
        {source && complete && <p role="status" className="font-semibold text-emerald-300">Course Analysis Complete — {completed}/{lessons.length} Lessons</p>}
        {!matching.length && <p className={muted}>{lessons.length ? "No lessons match your filters." : "No lessons imported."}</p>}
        <div className="grid gap-3 xl:grid-cols-2">
          {matching.map((lesson) => <LessonCard key={lesson.id} source={lesson}
            submit={command.mutate} pending={command.isPending} />)}
        </div>
      </section>;
    })}
  </section>;
}


export function LearningCenter({ data }: { data: ProgressData }) {
  return <>
    <MarketAssessment />
    <AdaptiveLearning />
    <KnowledgeAssessment />
    <YouTubeStatus status={data.youtube} />
    <YouTubeImporter data={data} />
    <details className={panel}><summary className="cursor-pointer font-semibold">Import a document, transcript or notes</summary>
      <ImportForm />
    </details>
    <Sources data={data} />
    {data.grokUsage.historicalUnconfirmedUsd > 0 && <p className={muted}>
      ${data.grokUsage.historicalUnconfirmedUsd.toFixed(6)} in unresolved reservations from previous UTC budget days.
    </p>}
  </>;
}
