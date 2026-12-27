import { useState } from 'react';

export default function Tally({ start }: { start: number }) {
  const [count, setCount] = useState(start);
  return <button onClick={() => setCount(count + 1)}>Tally: {count}</button>;
}
