const colours = ['#ffac24', '#ec4b3b', '#54bdec', '#4dd99c', '#965ed9', '#37404b', '#f3f1dd']
export function Palette({ value, pick }: { value: string; pick: (v: string) => void }) {
  return (
    <div className="palette">
      {colours.map((c) => (
        <button
          aria-label={`Use ${c}`}
          key={c}
          className={value === c ? 'chosen' : ''}
          onClick={() => pick(c)}
          style={{ background: c }}
        />
      ))}
      <input
        aria-label="Custom colour"
        type="color"
        value={value}
        onChange={(e) => pick(e.target.value)}
      />
    </div>
  )
}
