import { useEffect, useState } from 'react';

const diaryStorageKey = 'nesso-diary-v1';

function readDiaryRecords() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(diaryStorageKey) || '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([day, entry]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && entry && typeof entry === 'object' && !Array.isArray(entry)
    ).map(([day, entry]) => [day, {
      emotions: Array.isArray(entry.emotions) ? entry.emotions.filter((value) => typeof value === 'string').slice(0, 20) : [],
      mood: Number.isInteger(entry.mood) && entry.mood >= 1 && entry.mood <= 5 ? entry.mood : null,
      stress: Number.isInteger(entry.stress) && entry.stress >= 1 && entry.stress <= 5 ? entry.stress : null,
      anxiety: Number.isInteger(entry.anxiety) && entry.anxiety >= 1 && entry.anxiety <= 5 ? entry.anxiety : null,
      note: typeof entry.note === 'string' ? entry.note.slice(0, 2000) : '',
    }]));
  } catch { return {}; }
}

export default function useDiaryStorage() {
  const [records, setRecords] = useState(readDiaryRecords);
  const [savedLocally, setSavedLocally] = useState(true);
  useEffect(() => {
    try {
      window.localStorage.setItem(diaryStorageKey, JSON.stringify(records));
      setSavedLocally(true);
    } catch { setSavedLocally(false); }
  }, [records]);
  return { records, setRecords, savedLocally };
}
