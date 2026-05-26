/**
 * GenZPlug — /games page
 * Playable in-browser mini-games with real-time sessions + leaderboard
 */
import type { NextPage } from "next";
import { useState, useEffect, useRef, useCallback } from "react";
import { Trophy, Zap, Users, Play, X, RotateCcw, Crown, Star } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Tag, Spinner, C, F, fmt } from "@/components/ui";
import { gamesApi } from "@/lib/api";
import { useUser } from "@/lib/store";
import useSWR from "swr";

// ─── Game catalog ─────────────────────────────────────────────────────────────
const CATALOG = [
  { slug:"neon-clash",  name:"Neon Clash",  genre:"Battle",   icon:"⚔️",  hot:true,  col:C.cyan,   desc:"Guess the right number before your opponent. First to 100 wins." },
  { slug:"pixel-rush",  name:"Pixel Rush",  genre:"Puzzle",   icon:"🧩",  hot:false, col:C.purple, desc:"Slide tiles to solve the puzzle in fewest moves." },
  { slug:"orbit-wars",  name:"Orbit Wars",  genre:"Strategy", icon:"🚀",  hot:true,  col:C.pink,   desc:"Outmanoeuvre opponents to claim the most orbits." },
  { slug:"word-duel",   name:"Word Duel",   genre:"Word",     icon:"📝",  hot:false, col:C.amber,  desc:"Build the longest word from random letters. 60 seconds." },
  { slug:"stack-king",  name:"Stack King",  genre:"Arcade",   icon:"🏰",  hot:false, col:C.blue,   desc:"Stack blocks without toppling. Beat your high score." },
  { slug:"math-blitz",  name:"Math Blitz",  genre:"Quiz",     icon:"🧮",  hot:false, col:C.green,  desc:"Solve equations faster than your opponent." },
];

// ─── Neon Clash: guess the number 1–9 ────────────────────────────────────────
function NeonClash({ onScore }: { onScore: (s: number) => void }) {
  const [score, setScore] = useState(0);
  const [target, setTarget] = useState(() => Math.floor(Math.random() * 9) + 1);
  const [log,    setLog]   = useState<{ text: string; ok: boolean }[]>([]);
  const [streak, setStreak]= useState(0);
  const [timer,  setTimer] = useState(60);
  const [active, setActive]= useState(true);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setTimer(t => {
        if (t <= 1) { setActive(false); clearInterval(id); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => { if (!active) onScore(score); }, [active]);

  const guess = (n: number) => {
    if (!active) return;
    if (n === target) {
      const pts = 10 + streak * 2;
      setScore(s => s + pts);
      setStreak(s => s + 1);
      setLog(l => [{ text: `✅ Correct! +${pts} XP${streak >= 2 ? " 🔥" : ""}`, ok: true }, ...l.slice(0, 4)]);
      setTarget(Math.floor(Math.random() * 9) + 1);
    } else {
      setStreak(0);
      setLog(l => [{ text: `❌ Nope — try again`, ok: false }, ...l.slice(0, 4)]);
    }
  };

  const timerColor = timer > 20 ? C.green : timer > 10 ? C.amber : C.pink;

  return (
    <div style={{ textAlign: "center" }}>
      {/* Timer + score */}
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
        <div style={{ textAlign: "left" }}>
          <div style={{ fontSize: 11, color: C.muted }}>SCORE</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: C.cyan, fontFamily: F.brand }}>{score}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 11, color: C.muted }}>TIME</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: timerColor, fontFamily: F.brand }}>:{String(timer).padStart(2,"0")}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 11, color: C.muted }}>STREAK</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: C.amber, fontFamily: F.brand }}>{streak}🔥</div>
        </div>
      </div>

      {active ? (
        <>
          <div style={{ fontSize: 14, color: C.muted, marginBottom: 20 }}>
            Guess the hidden number (1–9)!
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginBottom: 20 }}>
            {[1,2,3,4,5,6,7,8,9].map(n => (
              <button key={n} onClick={() => guess(n)} style={{
                width: 60, height: 60, borderRadius: 14, border: `1.5px solid ${C.border}`,
                background: C.s2, color: C.text, fontSize: 22, fontWeight: 900,
                fontFamily: F.brand, cursor: "pointer", transition: "all .12s ease",
              }}
                onMouseEnter={e => { e.currentTarget.style.background = C.cyan+"20"; e.currentTarget.style.borderColor = C.cyan+"60"; }}
                onMouseLeave={e => { e.currentTarget.style.background = C.s2; e.currentTarget.style.borderColor = C.border; }}
              >{n}</button>
            ))}
          </div>
        </>
      ) : (
        <div style={{ padding: "20px 0" }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>🏆</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.cyan, fontFamily: F.brand, marginBottom: 4 }}>
            Time's up! Score: {score}
          </div>
          <div style={{ fontSize: 14, color: C.muted }}>XP awarded to your profile</div>
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 4, minHeight: 100 }}>
        {log.map((l, i) => (
          <div key={i} style={{ fontSize: 13, color: i === 0 ? (l.ok ? C.green : C.pink) : C.dim }}>{l.text}</div>
        ))}
      </div>
    </div>
  );
}

// ─── Math Blitz: quick maths ──────────────────────────────────────────────────
function MathBlitz({ onScore }: { onScore: (s: number) => void }) {
  const genQ = () => {
    const a = Math.floor(Math.random() * 20) + 1;
    const b = Math.floor(Math.random() * 20) + 1;
    const ops = ["+", "-", "×"];
    const op  = ops[Math.floor(Math.random() * ops.length)];
    const ans = op === "+" ? a + b : op === "-" ? a - b : a * b;
    return { q: `${a} ${op} ${b}`, ans };
  };

  const [{ q, ans }, setQ] = useState(genQ);
  const [input, setInput]  = useState("");
  const [score, setScore]  = useState(0);
  const [timer, setTimer]  = useState(45);
  const [active,setActive] = useState(true);
  const [flash, setFlash]  = useState<"right"|"wrong"|null>(null);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTimer(t => { if (t <= 1) { setActive(false); return 0; } return t - 1; }), 1000);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => { if (!active) onScore(score); }, [active]);

  const submit = () => {
    if (!active) return;
    if (parseInt(input) === ans) {
      setScore(s => s + 15);
      setFlash("right");
    } else {
      setFlash("wrong");
    }
    setInput("");
    setQ(genQ());
    setTimeout(() => setFlash(null), 300);
  };

  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 28 }}>
        <div><div style={{ fontSize: 11, color: C.muted }}>SCORE</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: C.green, fontFamily: F.brand }}>{score}</div></div>
        <div><div style={{ fontSize: 11, color: C.muted }}>TIME</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: timer > 15 ? C.green : C.pink, fontFamily: F.brand }}>
            :{String(timer).padStart(2,"0")}</div></div>
      </div>

      {active ? (
        <>
          <div style={{ fontSize: 52, fontWeight: 900, color: C.text, fontFamily: F.brand, marginBottom: 20,
            background: flash === "right" ? C.green+"20" : flash === "wrong" ? C.pink+"20" : "transparent",
            borderRadius: 14, padding: "12px 20px", transition: "background .15s ease" }}>
            {q} = ?
          </div>
          <input
            value={input}
            onChange={e => setInput(e.target.value.replace(/[^0-9-]/g, ""))}
            onKeyDown={e => e.key === "Enter" && submit()}
            placeholder="Your answer..."
            autoFocus
            style={{ width: "100%", maxWidth: 200, padding: "14px", textAlign: "center",
              background: C.s2, border: `2px solid ${C.border}`, borderRadius: 12,
              color: C.text, fontFamily: F.brand, fontSize: 24, fontWeight: 900, outline: "none",
              marginBottom: 16 }}
          />
          <Btn color={C.green} size="lg" onClick={submit} full>Submit</Btn>
        </>
      ) : (
        <div style={{ padding: "20px 0" }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>🧮</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.green, fontFamily: F.brand }}>Score: {score}</div>
        </div>
      )}
    </div>
  );
}

// ─── Word Duel: build words from letters ──────────────────────────────────────
function WordDuel({ onScore }: { onScore: (s: number) => void }) {
  const genLetters = () => {
    const consonants = "BCDFGHJKLMNPQRSTVWXYZ";
    const vowels = "AEIOU";
    let ls = "";
    for (let i = 0; i < 5; i++) ls += consonants[Math.floor(Math.random() * consonants.length)];
    for (let i = 0; i < 4; i++) ls += vowels[Math.floor(Math.random() * vowels.length)];
    return ls.split("").sort(() => Math.random() - 0.5);
  };

  const [letters, setLetters] = useState(genLetters);
  const [input,   setInput]   = useState("");
  const [score,   setScore]   = useState(0);
  const [words,   setWords]   = useState<string[]>([]);
  const [timer,   setTimer]   = useState(60);
  const [active,  setActive]  = useState(true);
  const [msg,     setMsg]     = useState("");

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTimer(t => { if (t <= 1) { setActive(false); return 0; } return t - 1; }), 1000);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => { if (!active) onScore(score); }, [active]);

  const submitWord = () => {
    const w = input.toUpperCase().trim();
    if (w.length < 2) { setMsg("Too short!"); setInput(""); return; }
    if (words.includes(w)) { setMsg("Already used!"); setInput(""); return; }

    // Check if word can be formed from letters
    const avail = [...letters];
    const valid = [...w].every(ch => { const i = avail.indexOf(ch); if (i >= 0) { avail.splice(i,1); return true; } return false; });
    if (!valid) { setMsg("Not in your letters!"); setInput(""); return; }

    const pts = w.length * 5;
    setScore(s => s + pts);
    setWords(ws => [...ws, w]);
    setMsg(`+${pts} XP`);
    setInput("");
    setTimeout(() => setMsg(""), 1000);
  };

  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
        <div><div style={{ fontSize: 11, color: C.muted }}>SCORE</div>
          <div style={{ fontSize: 30, fontWeight: 900, color: C.amber, fontFamily: F.brand }}>{score}</div></div>
        <div><div style={{ fontSize: 11, color: C.muted }}>TIME</div>
          <div style={{ fontSize: 30, fontWeight: 900, color: timer > 20 ? C.green : C.pink, fontFamily: F.brand }}>
            :{String(timer).padStart(2,"0")}</div></div>
        <div><div style={{ fontSize: 11, color: C.muted }}>WORDS</div>
          <div style={{ fontSize: 30, fontWeight: 900, color: C.purple, fontFamily: F.brand }}>{words.length}</div></div>
      </div>

      {active ? (
        <>
          {/* Letters */}
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 20 }}>
            {letters.map((l, i) => (
              <div key={i} onClick={() => setInput(inp => inp + l)}
                style={{ width: 48, height: 52, borderRadius: 10, background: C.s2,
                  border: `1.5px solid ${C.border}`, display: "flex", alignItems: "center",
                  justifyContent: "center", fontSize: 22, fontWeight: 900, color: C.cyan,
                  fontFamily: F.brand, cursor: "pointer", transition: "all .12s ease",
                  userSelect: "none" as any }}
                onMouseEnter={e => e.currentTarget.style.borderColor = C.cyan + "60"}
                onMouseLeave={e => e.currentTarget.style.borderColor = C.border}
              >{l}</div>
            ))}
          </div>

          <input value={input} onChange={e => setInput(e.target.value.toUpperCase().replace(/[^A-Z]/g,""))}
            onKeyDown={e => e.key === "Enter" && submitWord()} placeholder="Type or click letters..."
            style={{ width: "100%", maxWidth: 260, padding: "12px", textAlign: "center",
              background: C.s2, border: `2px solid ${C.border}`, borderRadius: 12,
              color: C.text, fontFamily: F.brand, fontSize: 20, fontWeight: 900,
              outline: "none", marginBottom: 12, letterSpacing: 4 }} />

          <div style={{ fontSize: 13, color: msg.startsWith("+") ? C.green : C.pink, minHeight: 18, marginBottom: 12 }}>
            {msg}
          </div>

          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <Btn color={C.amber} size="sm" onClick={submitWord}>Submit</Btn>
            <Btn color={C.muted} variant="outline" size="sm" onClick={() => setInput("")}>Clear</Btn>
            <Btn color={C.purple} variant="outline" size="sm" onClick={() => setLetters(genLetters())}>
              <RotateCcw size={12} /> Shuffle
            </Btn>
          </div>

          {words.length > 0 && (
            <div style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
              {words.map(w => <span key={w} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 99,
                background: C.amber+"15", color: C.amber, fontFamily: F.brand }}>{w}</span>)}
            </div>
          )}
        </>
      ) : (
        <div style={{ padding: "20px 0" }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>📝</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.amber, fontFamily: F.brand }}>
            Score: {score} · {words.length} words
          </div>
        </div>
      )}
    </div>
  );
}

const GAMES: Record<string, React.ComponentType<{ onScore: (s: number) => void }>> = {
  "neon-clash":  NeonClash,
  "math-blitz":  MathBlitz,
  "word-duel":   WordDuel,
};

// ─── Leaderboard row ──────────────────────────────────────────────────────────
function LBRow({ entry, rank }: { entry: any; rank: number }) {
  const colors = [C.amber, C.muted, C.muted];
  const crowns = ["👑","🥈","🥉"];
  const me = useUser();
  const isMe = entry.user?._id === me?._id || entry._id === me?._id;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px",
      borderRadius: 10, marginBottom: 5,
      background: isMe ? C.cyan+"10" : "transparent",
      border: `1px solid ${isMe ? C.cyan+"30" : "transparent"}` }}>
      <span style={{ fontSize: 16, fontWeight: 900, color: colors[rank - 1] || C.dim,
        width: 22, textAlign: "center" }}>
        {rank <= 3 ? crowns[rank-1] : rank}
      </span>
      <Avatar name={entry.user?.displayName || entry.name || "?"} src={entry.user?.avatar}
        size={32} color={isMe ? C.cyan : colors[rank-1] || C.muted} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: isMe ? C.cyan : C.text }}>
          {entry.user?.displayName || entry.name}
        </div>
        <div style={{ fontSize: 11, color: C.muted }}>{(entry.score || entry.pts || 0).toLocaleString()} pts</div>
      </div>
    </div>
  );
}

// ─── Games Page ───────────────────────────────────────────────────────────────
const GamesPage: NextPage = () => {
  const [activeGame, setActiveGame] = useState<typeof CATALOG[0] | null>(null);
  const [lastScore,  setLastScore]  = useState<number | null>(null);
  const [lbGame,     setLbGame]     = useState("neon-clash");
  const [sessions,   setSessions]   = useState<any[]>([]);

  const { data: lbData } = useSWR(`/games/leaderboard/${lbGame}`, null, { revalidateOnFocus: false });
  const lb = lbData?.leaderboard || [];

  const handleScore = async (score: number) => {
    setLastScore(score);
    if (activeGame && score > 0) {
      await gamesApi.createSession(activeGame.slug, false)
        .then(({ data }) => gamesApi.submitScore(data.session._id, score))
        .catch(() => {});
    }
  };

  const GameComponent = activeGame ? GAMES[activeGame.slug] : null;

  return (
    <Layout>
      <div style={{ padding: "24px 24px", overflowY: "auto", height: "100vh" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 24, fontWeight: 900, fontFamily: F.brand, color: C.text, marginBottom: 4 }}>
              🎮 Games Hub
            </div>
            <div style={{ fontSize: 14, color: C.muted }}>Play solo or challenge friends in real-time</div>
          </div>
          {activeGame && (
            <Btn color={C.pink} variant="outline" size="sm" onClick={() => { setActiveGame(null); setLastScore(null); }}>
              <X size={13} /> Exit Game
            </Btn>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: activeGame ? "1fr 320px" : "1fr 320px", gap: 24 }}>
          <div>
            {/* Active game */}
            {activeGame && GameComponent && (
              <Card style={{ padding: 28, marginBottom: 20 }} glow={activeGame.col}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
                  <span style={{ fontSize: 32 }}>{activeGame.icon}</span>
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: C.text, fontFamily: F.brand }}>
                      {activeGame.name}
                    </div>
                    <Tag color={activeGame.col}>{activeGame.genre}</Tag>
                  </div>
                </div>
                {lastScore !== null ? (
                  <div style={{ textAlign: "center", padding: "20px 0" }}>
                    <div style={{ fontSize: 60, marginBottom: 12 }}>🏆</div>
                    <div style={{ fontSize: 28, fontWeight: 900, color: activeGame.col, fontFamily: F.brand, marginBottom: 8 }}>
                      Final Score: {lastScore}
                    </div>
                    <div style={{ fontSize: 14, color: C.muted, marginBottom: 20 }}>
                      XP has been added to your profile!
                    </div>
                    <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
                      <Btn color={activeGame.col} onClick={() => setLastScore(null)}>
                        <RotateCcw size={13} /> Play Again
                      </Btn>
                      <Btn color={C.muted} variant="outline" onClick={() => { setActiveGame(null); setLastScore(null); }}>
                        Back to Lobby
                      </Btn>
                    </div>
                  </div>
                ) : (
                  <GameComponent onScore={handleScore} />
                )}
              </Card>
            )}

            {/* Game catalog grid */}
            {!activeGame && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 14 }}>
                {CATALOG.map(g => (
                  <Card key={g.slug} onClick={() => setActiveGame(g)} style={{ padding: 18, position: "relative" }}
                    glow={undefined}>
                    {g.hot && (
                      <span style={{ position: "absolute", top: 10, right: 10, fontSize: 10, fontWeight: 800,
                        background: C.pink+"25", color: C.pink, padding: "2px 7px", borderRadius: 99 }}>
                        HOT🔥
                      </span>
                    )}
                    <div style={{ fontSize: 40, marginBottom: 10 }}>{g.icon}</div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: C.text, marginBottom: 4 }}>{g.name}</div>
                    <Tag color={g.col} size="sm">{g.genre}</Tag>
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
                      {g.desc.slice(0, 60)}...
                    </div>
                    <Btn color={g.col} full size="sm" style={{ marginTop: 14 }}
                      icon={<Play size={12} />}>
                      Play Now
                    </Btn>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Leaderboard */}
          <div>
            <Card style={{ padding: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div style={{ fontSize: 15, fontWeight: 900, color: C.text, fontFamily: F.brand }}>
                  🏆 Leaderboard
                </div>
              </div>
              <select value={lbGame} onChange={e => setLbGame(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: C.s2,
                  border: `1px solid ${C.border}`, borderRadius: 8, color: C.text,
                  fontFamily: F.body, fontSize: 12, marginBottom: 14, outline: "none", cursor: "pointer" }}>
                {CATALOG.map(g => <option key={g.slug} value={g.slug}>{g.icon} {g.name}</option>)}
              </select>

              {lb.length === 0 ? (
                <div style={{ textAlign: "center", padding: "20px 0", color: C.muted, fontSize: 13 }}>
                  No scores yet — be first!
                </div>
              ) : (
                lb.slice(0, 10).map((e: any, i: number) => (
                  <LBRow key={e._id || i} entry={e} rank={i + 1} />
                ))
              )}
            </Card>

            {/* Quick stats */}
            <Card style={{ padding: 18, marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: C.text, marginBottom: 12 }}>⚡ Your Stats</div>
              {[
                { l:"Games Played", v:"—", col:C.cyan },
                { l:"Best Score",   v:"—", col:C.amber },
                { l:"Win Rate",     v:"—", col:C.green },
                { l:"XP Earned",    v:"—", col:C.purple },
              ].map(s => (
                <div key={s.l} style={{ display: "flex", justifyContent: "space-between",
                  padding: "8px 0", borderBottom: `1px solid ${C.border}`, fontSize: 13 }}>
                  <span style={{ color: C.muted }}>{s.l}</span>
                  <span style={{ color: s.col, fontWeight: 700, fontFamily: F.brand }}>{s.v}</span>
                </div>
              ))}
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default GamesPage;
