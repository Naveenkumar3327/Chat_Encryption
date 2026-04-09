import React from 'react';

const COLORS = [
  '#00a884', '#0078d4', '#e91e63', '#9c27b0',
  '#ff5722', '#607d8b', '#795548', '#009688',
];

function getColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return COLORS[Math.abs(hash) % COLORS.length];
}

export default function Avatar({ name = '?', size = 40 }) {
  const initials = name.slice(0, 2).toUpperCase();
  const bg = getColor(name);
  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: bg,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#fff',
      fontWeight: 600,
      fontSize: size * 0.38,
      flexShrink: 0,
      userSelect: 'none',
    }}>
      {initials}
    </div>
  );
}
