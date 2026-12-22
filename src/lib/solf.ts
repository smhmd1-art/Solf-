export const DUO_CITIES = [
  { name: "الرياض", latitude: 24.7136, longitude: 46.6753 },
  { name: "جدة", latitude: 21.4858, longitude: 39.1925 },
  { name: "الدمام", latitude: 26.4207, longitude: 50.0888 },
  { name: "مكة", latitude: 21.3891, longitude: 39.8579 },
  { name: "أبها", latitude: 18.2465, longitude: 42.5117 },
  { name: "الدوحة", latitude: 25.2854, longitude: 51.531 },
  { name: "دبي", latitude: 25.2048, longitude: 55.2708 },
  { name: "أبوظبي", latitude: 24.4539, longitude: 54.3773 },
  { name: "الكويت", latitude: 29.3759, longitude: 47.9774 },
  { name: "المنامة", latitude: 26.2285, longitude: 50.586 },
  { name: "مسقط", latitude: 23.588, longitude: 58.3829 },
] as const;

export type DuoCity = (typeof DUO_CITIES)[number]["name"];

export type DuoChat = {
  id: string;
  user_one: string;
  user_two: string;
  city_one: string | null;
  city_two: string | null;
  lat_one: number | null;
  lng_one: number | null;
  lat_two: number | null;
  lng_two: number | null;
  started_at: string;
  ended_at: string | null;
  like_one: boolean;
  like_two: boolean;
  country_one?: string | null;
  country_two?: string | null;
  nickname_one?: string | null;
  nickname_two?: string | null;
  continued_one?: boolean;
  continued_two?: boolean;
};

export type DuoMessage = {
  id: string;
  chat_id: string;
  sender_id: string;
  body: string;
  reply_to: string | null;
  created_at: string;
};

export type Guess = { userId: string; value: string; exact: number; close: number };

export type DuoGameState = {
  choices?: Record<string, string>;
  board?: (string | null)[];
  turn?: string;
  secret?: string;
  guesses?: Guess[];
  promptIndex?: number;
  mode?: "truth" | "dare";
  winner: string | null;
};

export type DuoGame = {
  chat_id: string;
  game_type: GameType;
  state: DuoGameState;
  updated_by: string;
  updated_at: string;
};

export type GameType = "rps" | "tictactoe" | "guess" | "would" | "truth";

export const GAME_NAMES: Record<GameType, string> = {
  rps: "حجرة ورقة مقص",
  tictactoe: "إكس أو",
  guess: "تخمين الرقم",
  would: "لو خيروك",
  truth: "صراحة ولا جرأة",
};

export function initialGameState(type: GameType): DuoGameState {
  if (type === "tictactoe") return { board: Array<string | null>(9).fill(null), turn: "X", winner: null };
  if (type === "rps") return { choices: {}, winner: null };
  if (type === "guess") return { secret: String(Math.floor(100 + Math.random() * 900)), guesses: [], winner: null };
  if (type === "truth") return { promptIndex: Math.floor(Math.random() * 12), mode: "truth", winner: null };
  return { promptIndex: Math.floor(Math.random() * 12), winner: null };
}

export function rockPaperScissorsWinner(first: string, second: string): 0 | 1 | 2 {
  if (first === second) return 0;
  const wins = first === "rock" ? "scissors" : first === "paper" ? "rock" : "paper";
  return wins === second ? 1 : 2;
}

export function ticTacToeWinner(board: (string | null)[]): "X" | "O" | null {
  const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  for (const line of lines) {
    const [a, b, c] = line;
    if (a === undefined || b === undefined || c === undefined) continue;
    const mark = board[a];
    if ((mark === "X" || mark === "O") && mark === board[b] && mark === board[c]) return mark;
  }
  return null;
}

export function scoreGuess(secret: string, guess: string) {
  let exact = 0;
  let close = 0;
  for (let index = 0; index < 3; index += 1) {
    const digit = guess[index];
    if (secret[index] === digit) exact += 1;
    else if (digit && secret.includes(digit)) close += 1;
  }
  return { exact, close };
}

export function nearestCity(latitude: number, longitude: number) {
  return DUO_CITIES.reduce((nearest, city) =>
    distanceKm(latitude, longitude, city.latitude, city.longitude) <
    distanceKm(latitude, longitude, nearest.latitude, nearest.longitude) ? city : nearest,
  );
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
