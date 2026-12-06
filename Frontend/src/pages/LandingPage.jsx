import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  LockKeyhole,
  MessageCircle,
  Mic,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Zap
} from "lucide-react";
import { useAuth } from "../context/useAuth";

const features = [
  {
    icon: MessageCircle,
    title: "Conversations that flow",
    description:
      "Keep your chats clear and organized. Pick up where you left off and keep the conversation moving."
  },
  {
    icon: Video,
    title: "More than messages",
    description:
      "Move from text to voice or video when a conversation deserves more than a few words."
  },
  {
    icon: Users,
    title: "Your people, together",
    description:
      "Find friends, see who's around, and bring your conversations into one simple space."
  },
  {
    icon: ShieldCheck,
    title: "Your account, protected",
    description:
      "Sign in securely and keep your conversations connected to your own account."
  }
];

function Brand({ light = false }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5" aria-label="HushTalk home">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
        <MessageCircle size={21} strokeWidth={2.4} />
      </span>
      <span className={`text-xl font-extrabold tracking-tight ${light ? "text-white" : "text-slate-950"}`}>
        hush<span className="text-indigo-500">talk</span>
      </span>
    </Link>
  );
}

function ChatPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[590px]">
      <div className="absolute -inset-5 rounded-[2.5rem] bg-gradient-to-br from-indigo-200/70 via-violet-100/50 to-sky-100/70 blur-2xl" />
      <div className="relative overflow-hidden rounded-[1.8rem] border border-white/80 bg-white shadow-[0_30px_100px_-35px_rgba(55,65,150,0.35)] ring-1 ring-slate-200/70">
        <div className="flex h-12 items-center gap-2 border-b border-slate-100 bg-white px-5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          <span className="ml-3 text-[11px] font-medium text-slate-400">A little more connected.</span>
        </div>
        <div className="grid min-h-[360px] grid-cols-[150px_1fr] sm:grid-cols-[190px_1fr]">
          <aside className="border-r border-slate-100 bg-slate-50/80 p-3 sm:p-4">
            <div className="mb-5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-600">Messages</span>
              <span className="grid h-6 w-6 place-items-center rounded-lg bg-indigo-600 text-white"><Sparkles size={12} /></span>
            </div>
            <div className="mb-3 h-7 rounded-lg bg-white ring-1 ring-slate-100" />
            <p className="mb-2 px-1 text-[8px] font-bold tracking-[0.15em] text-slate-400">YOUR CONVERSATIONS</p>
            {[
              ["Maya", "That sounds perfect!", "bg-violet-200", "M"],
              ["Alex", "See you soon 👋", "bg-amber-200", "A"],
              ["Jordan", "Sent you the photos", "bg-sky-200", "J"]
            ].map(([name, message, color, initial], index) => (
              <div key={name} className={`mb-1.5 flex items-center gap-2 rounded-xl p-2 ${index === 0 ? "bg-indigo-100/80" : ""}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${color} text-[10px] font-bold text-slate-700`}>{initial}</span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-bold text-slate-700">{name}</span>
                  <span className="block truncate text-[8px] text-slate-400">{message}</span>
                </span>
              </div>
            ))}
          </aside>
          <section className="flex min-w-0 flex-col bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <span className="relative grid h-8 w-8 place-items-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">M<span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400" /></span>
                <span><span className="block text-[11px] font-bold text-slate-800">Maya</span><span className="block text-[9px] text-emerald-500">Online</span></span>
              </div>
              <div className="flex gap-1.5 text-slate-400"><span className="grid h-7 w-7 place-items-center rounded-lg border border-slate-100"><Phone size={12} /></span><span className="grid h-7 w-7 place-items-center rounded-lg border border-slate-100"><Video size={12} /></span></div>
            </div>
            <div className="flex flex-1 flex-col justify-end gap-3 p-3 sm:p-5">
              <p className="mx-auto mb-1 rounded-full bg-slate-50 px-3 py-1 text-[8px] text-slate-400">Today · Just now</p>
              <div className="max-w-[78%] self-start rounded-2xl rounded-bl-md bg-slate-100 px-3 py-2.5 text-[10px] leading-relaxed text-slate-600 sm:text-[11px]">Hey! Are we still on for this evening?</div>
              <div className="max-w-[78%] self-end rounded-2xl rounded-br-md bg-indigo-600 px-3 py-2.5 text-[10px] leading-relaxed text-white shadow-md shadow-indigo-600/15 sm:text-[11px]">Absolutely. Looking forward to it! ✨</div>
              <div className="max-w-[78%] self-start rounded-2xl rounded-bl-md bg-slate-100 px-3 py-2.5 text-[10px] leading-relaxed text-slate-600 sm:text-[11px]">Same here 😊</div>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                <span className="flex-1 px-2 text-[9px] text-slate-400">Write a message...</span>
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-600 text-white"><ArrowUpRight size={14} /></span>
              </div>
            </div>
          </section>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-5 hidden items-center gap-2 rounded-2xl border border-white bg-white px-4 py-3 shadow-xl shadow-slate-300/40 sm:flex">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Zap size={17} /></span>
        <span><span className="block text-xs font-bold text-slate-800">Stay in sync</span><span className="block text-[10px] text-slate-400">Right where you left off</span></span>
      </div>
      <div className="absolute -right-4 top-12 hidden items-center gap-2 rounded-2xl border border-white bg-white px-3 py-2.5 shadow-xl shadow-slate-300/40 sm:flex">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><LockKeyhole size={15} /></span>
        <span className="text-[11px] font-bold text-slate-700">Your space, your people</span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const handleGetStarted = () => {
    navigate(isAuthenticated ? "/chat" : "/register");
  };

  return (
    <main className="min-h-screen overflow-hidden bg-white text-slate-900">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <Brand />
        <nav className="hidden items-center gap-8 md:flex">
          <a href="#features" className="text-sm font-medium text-slate-500 transition hover:text-indigo-600">Features</a>
          <a href="#about" className="text-sm font-medium text-slate-500 transition hover:text-indigo-600">Why HushTalk</a>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          {isAuthenticated ? (
            <Link to="/chat" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:bg-indigo-700">Open HushTalk <ArrowRight className="ml-1 inline" size={15} /></Link>
          ) : (
            <>
              <Link to="/login" className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100">Sign in</Link>
              <Link to="/register" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:bg-indigo-700">Get started <ArrowRight className="ml-1 inline" size={15} /></Link>
            </>
          )}
        </div>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-24 pt-12 sm:px-8 md:pt-20 lg:grid-cols-[0.92fr_1.08fr] lg:gap-8 lg:px-12 lg:pb-32 lg:pt-24">
        <div className="pointer-events-none absolute -left-48 top-0 h-[480px] w-[480px] rounded-full bg-indigo-100/70 blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-20 h-[380px] w-[380px] rounded-full bg-sky-100/60 blur-3xl" />
        <div className="relative z-[1] max-w-xl landing-fade-up">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50/80 px-3.5 py-2 text-xs font-semibold text-indigo-700">
            <Sparkles size={14} /> A calmer way to stay connected
          </div>
          <h1 className="text-5xl font-black leading-[1.06] tracking-[-0.055em] text-slate-950 sm:text-6xl lg:text-[4.4rem]">
            Good talks.
            <br />
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 bg-clip-text text-transparent">Closer connections.</span>
          </h1>
          <p className="mt-7 max-w-lg text-base leading-8 text-slate-500 sm:text-lg">
            The little moments matter. HushTalk brings your messages, calls, and favorite people together in one simple space.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <button onClick={handleGetStarted} className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-7 py-4 text-sm font-bold text-white shadow-xl shadow-indigo-600/25 transition duration-300 hover:-translate-y-1 hover:bg-indigo-700">
              {isAuthenticated ? "Go to your chats" : "Get started for free"}
              <ArrowRight size={17} className="transition group-hover:translate-x-1" />
            </button>
            <a href="#features" className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white/80 px-7 py-4 text-sm font-bold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/50">Explore features</a>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-500" /> Simple to use</span>
            <span className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-500" /> Messages and calls</span>
            <span className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-500" /> Your own space</span>
          </div>
        </div>
        <div className="relative z-[1] px-1 py-4 sm:px-5 lg:py-0 landing-fade-up">
          <ChatPreview />
        </div>
      </section>

      <section id="features" className="border-y border-slate-100 bg-slate-50/80 px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Made for real conversations</p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">Everything you need to keep in touch.</h2>
            <p className="mt-4 text-sm leading-7 text-slate-500 sm:text-base">Less clutter. More connection. The essentials for conversations that feel natural.</p>
          </div>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, description }, index) => (
              <article key={title} className="group rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-100/50">
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${index % 2 === 0 ? "bg-indigo-50 text-indigo-600" : "bg-sky-50 text-sky-600"}`}><Icon size={22} /></span>
                <h3 className="mt-6 text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-500">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="relative overflow-hidden px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="absolute -right-32 top-0 h-80 w-80 rounded-full bg-violet-100/70 blur-3xl" />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 rounded-[2rem] bg-slate-950 px-7 py-10 text-white sm:px-12 sm:py-14 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-indigo-300"><MessageCircle size={14} /> Your next conversation starts here</span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Make room for more good conversations.</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-slate-300">Bring your people a little closer. Start a conversation on HushTalk today.</p>
          </div>
          <button onClick={handleGetStarted} className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-white px-6 py-4 text-sm font-bold text-slate-950 transition hover:-translate-y-1 hover:bg-indigo-50">
            {isAuthenticated ? "Open your chats" : "Join HushTalk"} <ArrowUpRight size={17} />
          </button>
        </div>
      </section>

      <footer className="border-t border-slate-100 px-5 py-7 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Brand />
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} HushTalk. Made for meaningful conversations.</p>
          <div className="flex items-center gap-4 text-xs font-medium text-slate-500"><Link to="/login" className="hover:text-indigo-600">Sign in</Link><Link to="/register" className="hover:text-indigo-600">Create account</Link></div>
        </div>
      </footer>
    </main>
  );
}