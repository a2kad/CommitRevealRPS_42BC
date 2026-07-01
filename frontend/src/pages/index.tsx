'use client';

import { useEffect, useRef, useState } from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import {
  useAccount,
  useChainId,
  useReadContracts,
  useWaitForTransactionReceipt,
  useWatchContractEvent,
  useWriteContract,
} from 'wagmi';
import { baseSepolia } from 'wagmi/chains';
import { encodePacked, keccak256, type Address, type Hex } from 'viem';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertTriangle,
  Loader2,
  PartyPopper,
  ShieldAlert,
  Skull,
  Swords,
  Users,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// CONSTANTS
// ---------------------------------------------------------------------------

const CONTRACT_ADDRESS = '0x6357D2963bceF0361311844e39106587c219a4EA' as const;


const ADMIN_ADDRESS = '0x15192bA08f3D6240E3DeF8524c547f13B2f40a2b' as const;

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as const;
const ZERO_BYTES32 =
  '0x0000000000000000000000000000000000000000000000000000000000000' as const;

const CONTRACT_ABI = [
  {
    type: 'function',
    name: 'commit',
    stateMutability: 'nonpayable',
    inputs: [{ name: '_dataHash', type: 'bytes32' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'reveal',
    stateMutability: 'nonpayable',
    inputs: [
      { name: '_move', type: 'uint8' },
      { name: '_secret', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'playerA',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'playerB',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'commitA',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'commitB',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'moveA',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    type: 'function',
    name: 'moveB',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    // STUB — does not exist on-chain yet. See note above.
    type: 'function',
    name: 'emergencyReset',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'event',
    name: 'Committed',
    inputs: [{ name: 'player', type: 'address', indexed: true }],
    anonymous: false,
  },
  {
    type: 'event',
    name: 'Revealed',
    inputs: [
      { name: 'player', type: 'address', indexed: true },
      { name: 'move', type: 'uint8', indexed: false },
    ],
    anonymous: false,
  },
  {
    type: 'event',
    name: 'GameOver',
    inputs: [{ name: 'winner', type: 'address', indexed: true }],
    anonymous: false,
  },
] as const;

const MOVES = [
  { value: 1, label: 'Rock', emoji: '🪨' },
  { value: 2, label: 'Paper', emoji: '📄' },
  { value: 3, label: 'Scissors', emoji: '✂️' },
] as const;

type MoveValue = (typeof MOVES)[number]['value'];

const MOVE_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Rock',
  2: 'Paper',
  3: 'Scissors',
};

const LS_MOVE_KEY = 'rps_pending_move';
const LS_SECRET_KEY = 'rps_pending_secret';

// ---------------------------------------------------------------------------
// HELPERS
// ---------------------------------------------------------------------------

function short(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function sameAddress(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

// ---------------------------------------------------------------------------
// COMPONENT
// ---------------------------------------------------------------------------

type GameState = 'idle' | 'result';

export default function Home() {
  const [isMounted, setIsMounted] = useState(false);
  const [selectedMove, setSelectedMove] = useState<MoveValue | null>(null);
  const [secret, setSecret] = useState('');
  const [revealMove, setRevealMove] = useState<MoveValue | null>(null);
  const [revealSecret, setRevealSecret] = useState('');

  // --- Game Result Observer state --------------------------------------
  const [gameState, setGameState] = useState<GameState>('idle');
  const [lastResult, setLastResult] = useState<{ winner: Address } | null>(
    null,
  );

  const { address, isConnected } = useAccount();
  const chainId = useChainId();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Prefill the reveal form from localStorage so the user can never lose
  // their secret between the commit and reveal transactions.
  useEffect(() => {
    if (!isMounted) return;
    const savedMove = window.localStorage.getItem(LS_MOVE_KEY);
    const savedSecret = window.localStorage.getItem(LS_SECRET_KEY);
    if (savedMove) setRevealMove(Number(savedMove) as MoveValue);
    if (savedSecret) setRevealSecret(savedSecret);
  }, [isMounted]);

  // ---------------------------------------------------------------------
  // READS (batched via multicall)
  // ---------------------------------------------------------------------
  const contractBase = { address: CONTRACT_ADDRESS, abi: CONTRACT_ABI } as const;

  const { data, refetch, isLoading: isLoadingReads } = useReadContracts({
    contracts: [
      { ...contractBase, functionName: 'playerA' },
      { ...contractBase, functionName: 'playerB' },
      { ...contractBase, functionName: 'commitA' },
      { ...contractBase, functionName: 'commitB' },
      { ...contractBase, functionName: 'moveA' },
      { ...contractBase, functionName: 'moveB' },
    ],
    query: {
      enabled: isMounted && isConnected,
      refetchInterval: 5000,
    },
  });

  const playerA = (data?.[0]?.result as Address | undefined) ?? ZERO_ADDRESS;
  const playerB = (data?.[1]?.result as Address | undefined) ?? ZERO_ADDRESS;
  const commitA = (data?.[2]?.result as Hex | undefined) ?? ZERO_BYTES32;
  const commitB = (data?.[3]?.result as Hex | undefined) ?? ZERO_BYTES32;
  const moveA = Number(data?.[4]?.result ?? 0);
  const moveB = Number(data?.[5]?.result ?? 0);

  const amPlayerA = sameAddress(address, playerA);
  const amPlayerB = sameAddress(address, playerB);
  const myCommitHash = amPlayerA ? commitA : amPlayerB ? commitB : ZERO_BYTES32;
  const myMove = amPlayerA ? moveA : amPlayerB ? moveB : 0;

  const hasCommitted = myCommitHash !== ZERO_BYTES32;
  const hasRevealed = hasCommitted && myMove !== 0;
  const roomFull =
    playerA !== ZERO_ADDRESS && playerB !== ZERO_ADDRESS && !amPlayerA && !amPlayerB;

  const isWrongNetwork = isConnected && chainId !== baseSepolia.id;

  // The contract only ever tracks a single global room (one match at a
  // time), so a GameOver event isn't necessarily about *this* wallet — two
  // other players could finish a round while we're just spectating. We keep
  // a ref mirroring `hasCommitted` so the event handler (which runs outside
  // React's render cycle) can check "was I actually in this room" before
  // popping the result view.
  const wasParticipantRef = useRef(hasCommitted);
  useEffect(() => {
    wasParticipantRef.current = hasCommitted;
  }, [hasCommitted]);

  // ---------------------------------------------------------------------
  // GAME RESULT OBSERVER — listens for GameOver in real time
  // ---------------------------------------------------------------------
  useWatchContractEvent({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    eventName: 'GameOver',
    enabled: isMounted && isConnected && !isWrongNetwork,
    onLogs: (logs) => {
      const latest = logs[logs.length - 1];
      const winner = latest?.args?.winner as Address | undefined;
      if (!winner) return;
      if (!wasParticipantRef.current) return; // not our round — ignore

      setLastResult({ winner });
      setGameState('result');
      // The contract already reset playerA/B, commitA/B, moveA/B on-chain —
      // pull fresh state immediately instead of waiting for the next poll.
      refetch();
    },
  });

  function handlePlayAgain() {
    setSelectedMove(null);
    setSecret('');
    setRevealMove(null);
    setRevealSecret('');
    window.localStorage.removeItem(LS_MOVE_KEY);
    window.localStorage.removeItem(LS_SECRET_KEY);
    setLastResult(null);
    setGameState('idle');
    refetch();
  }

  // ---------------------------------------------------------------------
  // WRITES
  // ---------------------------------------------------------------------
  const {
    writeContract: writeCommit,
    data: commitHash,
    isPending: isCommitPending,
    error: commitError,
  } = useWriteContract({
    mutation: {
      onSuccess: () => {
        // CRITICAL UX: persist the move + secret as soon as the tx is sent,
        // so a page refresh or lost tab never costs the user their reveal.
        if (selectedMove !== null) {
          window.localStorage.setItem(LS_MOVE_KEY, String(selectedMove));
          window.localStorage.setItem(LS_SECRET_KEY, secret);
          setRevealMove(selectedMove);
          setRevealSecret(secret);
        }
      },
    },
  });

  const {
    writeContract: writeReveal,
    data: revealHash,
    isPending: isRevealPending,
    error: revealError,
  } = useWriteContract({
    mutation: {
      onSuccess: () => {
        window.localStorage.removeItem(LS_MOVE_KEY);
        window.localStorage.removeItem(LS_SECRET_KEY);
      },
    },
  });

  const {
    writeContract: writeAdminReset,
    isPending: isAdminPending,
    error: adminError,
  } = useWriteContract();

  const { isLoading: isCommitConfirming } = useWaitForTransactionReceipt({
    hash: commitHash,
  });
  const { isLoading: isRevealConfirming } = useWaitForTransactionReceipt({
    hash: revealHash,
  });

  const activeError = commitError ?? revealError ?? adminError;

  function handleCommit() {
    if (selectedMove === null || secret.trim().length === 0) return;
    const dataHash = keccak256(
      encodePacked(['uint8', 'string'], [selectedMove, secret]),
    );
    writeCommit({
      address: CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
      functionName: 'commit',
      args: [dataHash],
    });
  }

  function handleReveal() {
    if (revealMove === null || revealSecret.trim().length === 0) return;
    writeReveal({
      address: CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
      functionName: 'reveal',
      args: [revealMove, revealSecret],
    });
  }

  function handleEmergencyReset() {
    writeAdminReset({
      address: CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
      functionName: 'emergencyReset',
      args: [],
    });
  }

  // Avoid hydration mismatches: wallet/localStorage state is client-only.
  if (!isMounted) {
    return null;
  }

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-zinc-950 p-4">
      <Card className="relative w-full max-w-md overflow-hidden border-zinc-800 bg-zinc-900 text-zinc-100 shadow-2xl">
        {/* ---------------------------------------------------------------- */}
        {/* GAME RESULT OVERLAY — covers the card when a round just ended    */}
        {/* ---------------------------------------------------------------- */}
        {gameState === 'result' && lastResult && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 bg-zinc-950/95 p-8 text-center backdrop-blur-sm">
            {lastResult.winner === ZERO_ADDRESS ? (
              <>
                <Swords className="h-10 w-10 text-zinc-400" />
                <div className="space-y-1">
                  <h3 className="text-2xl font-bold tracking-tight text-zinc-100">
                    IT'S A TIE!
                  </h3>
                  <Badge className="bg-zinc-700 text-zinc-200 hover:bg-zinc-700">
                    Same move — no winner
                  </Badge>
                </div>
              </>
            ) : sameAddress(lastResult.winner, address) ? (
              <>
                <PartyPopper className="h-10 w-10 text-emerald-400" />
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold tracking-tight text-emerald-400">
                    YOU WON!
                  </h3>
                  <Badge className="bg-emerald-500 text-zinc-950 hover:bg-emerald-500">
                    Winner: {short(lastResult.winner)}
                  </Badge>
                </div>
              </>
            ) : (
              <>
                <Skull className="h-10 w-10 text-red-400" />
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold tracking-tight text-red-400">
                    YOU LOST!
                  </h3>
                  <Badge className="bg-red-600 text-zinc-50 hover:bg-red-600">
                    Winner: {short(lastResult.winner)}
                  </Badge>
                </div>
              </>
            )}

            <Button
              className="w-full max-w-[220px] bg-zinc-100 text-zinc-900 hover:bg-zinc-300"
              onClick={handlePlayAgain}
            >
              Play again
            </Button>
          </div>
        )}

        <CardHeader className="space-y-1 border-b border-zinc-800 pb-4">
          <CardTitle className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-50">
            <Swords className="h-5 w-5 text-zinc-400" />
            Commit-Reveal RPS
          </CardTitle>
          <CardDescription className="text-zinc-500">
            Anti-MEV Rock · Paper · Scissors on Base Sepolia
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {/* ------------------------------------------------------------ */}
          {/* STATE 1 — DISCONNECTED                                       */}
          {/* ------------------------------------------------------------ */}
          {!isConnected ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <p className="text-sm text-zinc-400">
                Connect a wallet to view the room and play.
              </p>
              <ConnectButton />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wide text-zinc-500">
                  Connected as
                </span>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-zinc-700 font-mono text-zinc-300"
                  >
                    {short(address ?? '')}
                  </Badge>
                  <ConnectButton
                    showBalance={false}
                    accountStatus="avatar"
                    chainStatus="icon"
                  />
                </div>
              </div>

              {isWrongNetwork && (
                <Alert variant="destructive" className="border-amber-900 bg-amber-950 text-amber-200">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Wrong network</AlertTitle>
                  <AlertDescription>
                    Please switch your wallet to Base Sepolia to interact with
                    this contract.
                  </AlertDescription>
                </Alert>
              )}

              {(isCommitConfirming || isRevealConfirming) && (
                <Alert className="border-zinc-700 bg-zinc-800/60 text-zinc-200">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <AlertTitle>Waiting for blockchain confirmation...</AlertTitle>
                  <AlertDescription className="text-zinc-400">
                    Your {isCommitConfirming ? 'commit' : 'reveal'} transaction
                    was sent and is being mined on Base Sepolia. This usually
                    takes a few seconds.
                  </AlertDescription>
                </Alert>
              )}

              {/* -------------------------------------------------------- */}
              {/* STATE 2 — ROOM STATUS                                    */}
              {/* -------------------------------------------------------- */}
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-4">
                <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-wide text-zinc-500">
                  <Users className="h-3.5 w-3.5" />
                  Room status
                  {isLoadingReads && (
                    <Loader2 className="h-3 w-3 animate-spin text-zinc-600" />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1 rounded-md border border-zinc-800 p-3">
                    <span className="text-xs text-zinc-500">Player A</span>
                    {playerA === ZERO_ADDRESS ? (
                      <Badge className="w-fit bg-zinc-800 text-zinc-400 hover:bg-zinc-800">
                        Free
                      </Badge>
                    ) : (
                      <Badge className="w-fit bg-zinc-100 text-zinc-900 hover:bg-zinc-100">
                        {amPlayerA ? 'You' : short(playerA)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 rounded-md border border-zinc-800 p-3">
                    <span className="text-xs text-zinc-500">Player B</span>
                    {playerB === ZERO_ADDRESS ? (
                      <Badge className="w-fit bg-zinc-800 text-zinc-400 hover:bg-zinc-800">
                        Free
                      </Badge>
                    ) : (
                      <Badge className="w-fit bg-zinc-100 text-zinc-900 hover:bg-zinc-100">
                        {amPlayerB ? 'You' : short(playerB)}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* -------------------------------------------------------- */}
              {/* ROOM FULL — neither seat belongs to the user             */}
              {/* -------------------------------------------------------- */}
              {roomFull && (
                <Alert className="border-zinc-800 bg-zinc-950/50 text-zinc-300">
                  <ShieldAlert className="h-4 w-4" />
                  <AlertTitle>Room is full</AlertTitle>
                  <AlertDescription className="text-zinc-500">
                    Both seats are taken by other players. Wait for the current
                    round to resolve and try again.
                  </AlertDescription>
                </Alert>
              )}

              {/* -------------------------------------------------------- */}
              {/* STATE 3 — COMMIT PHASE                                   */}
              {/* -------------------------------------------------------- */}
              {!roomFull && !hasCommitted && (
                <div className="space-y-3 rounded-lg border border-zinc-800 p-4">
                  <Label className="text-xs uppercase tracking-wide text-zinc-500">
                    Choose your move
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {MOVES.map((m) => (
                      <Button
                        key={m.value}
                        type="button"
                        variant={selectedMove === m.value ? 'default' : 'outline'}
                        className={
                          selectedMove === m.value
                            ? 'border-zinc-100 bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                            : 'border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800'
                        }
                        onClick={() => setSelectedMove(m.value)}
                      >
                        <span className="mr-1">{m.emoji}</span>
                        {m.label}
                      </Button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="secret" className="text-xs uppercase tracking-wide text-zinc-500">
                      Secret phrase
                    </Label>
                    <Input
                      id="secret"
                      type="text"
                      placeholder="A password only you know"
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      className="border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-600"
                    />
                    <p className="text-xs text-zinc-600">
                      You'll need this exact phrase again to reveal your move.
                      It's saved locally so you won't lose it.
                    </p>
                  </div>

                  <Button
                    className="w-full bg-zinc-100 text-zinc-900 hover:bg-zinc-300"
                    disabled={
                      selectedMove === null ||
                      secret.trim().length === 0 ||
                      isCommitPending ||
                      isCommitConfirming
                    }
                    onClick={handleCommit}
                  >
                    {isCommitPending || isCommitConfirming ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {isCommitPending ? 'Confirm in wallet...' : 'Confirming...'}
                      </>
                    ) : (
                      'Commit move'
                    )}
                  </Button>
                </div>
              )}

              {/* -------------------------------------------------------- */}
              {/* STATE 4 — REVEAL PHASE                                   */}
              {/* -------------------------------------------------------- */}
              {hasCommitted && !hasRevealed && (
                <div className="space-y-3 rounded-lg border border-emerald-900 bg-emerald-950/20 p-4">
                  <Label className="text-xs uppercase tracking-wide text-emerald-400">
                    Reveal your move
                  </Label>
                  <p className="text-xs text-zinc-500">
                    Your commit was received. Enter the same move and secret to
                    reveal — the fields below were auto-filled from your last
                    commit on this device.
                  </p>

                  <div className="grid grid-cols-3 gap-2">
                    {MOVES.map((m) => (
                      <Button
                        key={m.value}
                        type="button"
                        variant={revealMove === m.value ? 'default' : 'outline'}
                        className={
                          revealMove === m.value
                            ? 'border-emerald-500 bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                            : 'border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800'
                        }
                        onClick={() => setRevealMove(m.value)}
                      >
                        <span className="mr-1">{m.emoji}</span>
                        {m.label}
                      </Button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="reveal-secret" className="text-xs uppercase tracking-wide text-zinc-500">
                      Secret phrase
                    </Label>
                    <Input
                      id="reveal-secret"
                      type="text"
                      value={revealSecret}
                      onChange={(e) => setRevealSecret(e.target.value)}
                      className="border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-600"
                    />
                  </div>

                  <Button
                    className="w-full bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                    disabled={
                      revealMove === null ||
                      revealSecret.trim().length === 0 ||
                      isRevealPending ||
                      isRevealConfirming
                    }
                    onClick={handleReveal}
                  >
                    {isRevealPending || isRevealConfirming ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {isRevealPending ? 'Confirm in wallet...' : 'Confirming...'}
                      </>
                    ) : (
                      'Reveal move'
                    )}
                  </Button>
                </div>
              )}

              {/* -------------------------------------------------------- */}
              {/* WAITING ON OPPONENT                                      */}
              {/* -------------------------------------------------------- */}
              {hasRevealed && (
                <Alert className="border-zinc-800 bg-zinc-950/50 text-zinc-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <AlertTitle>Waiting for your opponent</AlertTitle>
                  <AlertDescription className="text-zinc-500">
                    You revealed {MOVE_LABELS[myMove]}. The round resolves
                    automatically once both players reveal.
                  </AlertDescription>
                </Alert>
              )}

              {/* -------------------------------------------------------- */}
              {/* TRANSACTION ERRORS                                       */}
              {/* -------------------------------------------------------- */}
              {activeError && (
                <Alert variant="destructive" className="border-red-900 bg-red-950/40 text-red-300">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Transaction failed</AlertTitle>
                  <AlertDescription className="break-words text-red-400">
                    {activeError.message}
                  </AlertDescription>
                </Alert>
              )}

              {/* -------------------------------------------------------- */}
              {/* ADMIN OVERRIDE — hidden unless address === ADMIN_ADDRESS */}
              {/* -------------------------------------------------------- */}
              {sameAddress(address, ADMIN_ADDRESS) && (
                <div className="space-y-2 rounded-lg border border-red-900/60 bg-red-950/10 p-4">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-red-500">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Admin override
                  </div>
                  <p className="text-xs text-zinc-500">
                    Force-resets the room state. Requires an{' '}
                    <code className="text-red-400">emergencyReset()</code>{' '}
                    function on the contract — not present in the current
                    deployment.
                  </p>
                  <Button
                    variant="destructive"
                    className="w-full bg-red-600 hover:bg-red-700"
                    disabled={isAdminPending}
                    onClick={handleEmergencyReset}
                  >
                    {isAdminPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Resetting...
                      </>
                    ) : (
                      'Emergency reset'
                    )}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>

        <CardFooter className="border-t border-zinc-800 pt-4">
          <p className="w-full text-center text-xs text-zinc-600">
            Base Sepolia testnet — commit and reveal use the same secret.
          </p>
        </CardFooter>
      </Card>
    </main>
  );
}
