import type { Rank } from '../../engine';
// Two mirrored woodcut-style portraits, scaled as a unit to fit the index.
export function Court({ rank }: { rank: Rank }) {
  const king = rank === 13,
    queen = rank === 12;
  const hair = queen ? '#e5ac3e' : '#253550';
  const gold = '#efb93f',
    red = '#c53336',
    navy = '#203b62';
  return (
    <svg
      viewBox="0 0 70 136"
      fill="#fff2d1"
      stroke="#141f2c"
      strokeWidth="1.5"
      strokeLinejoin="round"
    >
      {[0, 180].map((angle) => (
        <g key={angle} transform={'rotate(' + String(angle) + ' 35 68)'}>
          <path d="M1 68V1H69V68" fill="#fff8e8" />
          <path d="M8 50L3 13 8 4 13 13Z" fill={king ? gold : navy} />
          <path fill={hair} d="M46 12 Q66 17 61 35L66 48 45 53 29 36 22 16Z" />
          <path fill={red} d="M1 68V56L30 39 65 51 69 58V68" />
          <path
            fill={navy}
            d="M6 68 23 44 37 48 26 68M69 68 43 42 55 41 69 50Z"
          />
          <path
            fill={gold}
            d="M23 40 49 68H59L30 36ZM2 68 14 51 10 49 1 59ZM26 68L43 43 49 45 33 68"
          />
          <path
            fill="#ffe4bb"
            d="M28 16 26 24 20 31 26 32 27 39Q27 43 37 41L40 47 50 40 47 27Q55 19 46 23L46 13Z"
          />
          <path fill="#142134" d="M28 24Q32 21 39 25L28 25M30 27H36L33 29Z" />
          <path stroke={red} d="M26 35H33" />
          {king ? (
            <path
              fill={hair}
              d="M24 33Q32 30 38 34L45 26Q54 43 33 54L25 47 23 39 30 41 34 37 25 36Z"
            />
          ) : (
            <path fill={hair} d="M43 17Q39 33 53 38L51 45Q63 40 56 31L52 19Z" />
          )}
          <path
            fill={gold}
            d={
              rank === 11
                ? 'M20 16Q5 8 29 5Q62 -2 59 17L49 22Z'
                : 'M20 19 16 4 29 12 33 3 41 12 54 3 51 19Z'
            }
          />
          <path fill={red} d="M20 15H52V20H20Z" />
          <path fill={gold} d="M37 13 41 17 37 22 33 17Z" />
          <path fill={queen ? red : gold} d="M7 28 12 34 7 40 2 34Z" />
          <g fill={gold}>
            <circle cx="60" cy="55" r="3" />
            <circle cx="53" cy="49" r="2" />
            <circle cx="16" cy="61" r="3" />
          </g>
          <path
            stroke="#fff3ce"
            strokeWidth="1.1"
            d="M53 22Q65 32 57 39M57 19Q64 26 61 33M32 44L35 48"
          />
        </g>
      ))}
    </svg>
  );
}
