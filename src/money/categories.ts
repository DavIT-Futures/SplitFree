/**
 * Expense categories: a fixed list (key stored in the database, Polish name
 * shown through tr(), an Ionicons icon) and a guess from the expense's title.
 */
import { tr } from '@/i18n';

export type CategoryKey = 'food' | 'groceries' | 'transport' | 'fuel' | 'stay' | 'fun' | 'bills' | 'home' | 'gifts' | 'other';

type Category = { key: CategoryKey; icon: string; words: string[] };

export const CATEGORIES: Category[] = [
  { key: 'food', icon: 'restaurant-outline', words: ['obiad', 'kolacja', 'śniadanie', 'restauracja', 'pizza', 'kebab', 'burger', 'lunch', 'dinner', 'breakfast', 'restaurant', 'kawa', 'coffee', 'lody', 'ice cream', 'bar', 'piwo', 'beer', 'drinki', 'drinks', 'sushi', 'jedzenie', 'food'] },
  { key: 'groceries', icon: 'cart-outline', words: ['zakupy', 'biedronk', 'lidl', 'żabka', 'kaufland', 'auchan', 'carrefour', 'spożywcze', 'groceries', 'supermarket', 'market', 'sklep', 'shop', 'chleb', 'bread', 'woda', 'water'] },
  { key: 'transport', icon: 'bus-outline', words: ['bilet', 'tickets', 'ticket', 'taxi', 'taksówka', 'uber', 'bolt', 'pociąg', 'train', 'bus', 'autobus', 'samolot', 'lot', 'flight', 'prom', 'ferry', 'parking', 'autostrada', 'toll', 'wynajem auta', 'car rental', 'metro'] },
  { key: 'fuel', icon: 'speedometer-outline', words: ['paliwo', 'benzyna', 'diesel', 'tankowanie', 'orlen', 'fuel', 'petrol', 'gas station', 'lpg', 'ładowanie', 'charging'] },
  { key: 'stay', icon: 'bed-outline', words: ['nocleg', 'hotel', 'airbnb', 'booking', 'apartament', 'hostel', 'kemping', 'camping', 'stay', 'accommodation', 'pensjonat', 'domek'] },
  { key: 'fun', icon: 'ticket-outline', words: ['kino', 'cinema', 'muzeum', 'museum', 'koncert', 'concert', 'wejściówki', 'entry', 'wycieczka', 'tour', 'basen', 'pool', 'narty', 'skipass', 'ski', 'nurkowanie', 'diving', 'kajaki', 'gra', 'game', 'impreza', 'party'] },
  { key: 'bills', icon: 'flash-outline', words: ['prąd', 'gaz', 'internet', 'rachunek', 'rachunki', 'woda rachunek', 'electricity', 'bill', 'bills', 'netflix', 'spotify', 'abonament', 'subscription', 'telefon', 'phone'] },
  { key: 'home', icon: 'home-outline', words: ['czynsz', 'rent', 'mieszkanie', 'flat', 'sprzątanie', 'cleaning', 'chemia', 'meble', 'furniture', 'naprawa', 'repair', 'ikea'] },
  { key: 'gifts', icon: 'gift-outline', words: ['prezent', 'gift', 'urodziny', 'birthday', 'kwiaty', 'flowers', 'wesele', 'wedding', 'zrzutka'] },
  { key: 'other', icon: 'ellipsis-horizontal-circle-outline', words: [] },
];

export function categoryName(key: string | null): string {
  switch (key) {
    case 'food':
      return tr('Jedzenie');
    case 'groceries':
      return tr('Zakupy spożywcze');
    case 'transport':
      return tr('Transport');
    case 'fuel':
      return tr('Paliwo');
    case 'stay':
      return tr('Nocleg');
    case 'fun':
      return tr('Rozrywka');
    case 'bills':
      return tr('Rachunki');
    case 'home':
      return tr('Dom');
    case 'gifts':
      return tr('Prezenty');
    default:
      return tr('Inne');
  }
}

export function categoryIcon(key: string | null): string {
  return (CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[CATEGORIES.length - 1]).icon;
}

const norm = (s: string) => s.toLowerCase().normalize('NFC');

/** Guesses the category from the title ("Paliwo Orlen" → fuel); null when nothing fits. */
export function guessCategory(title: string): CategoryKey | null {
  const t = ` ${norm(title).replace(/[^\p{L}\p{N} ]+/gu, ' ')} `;
  let best: { key: CategoryKey; len: number } | null = null;
  for (const c of CATEGORIES) {
    for (const w of c.words) {
      // Whole word, or for words of 4+ letters the start of one ("biedronk" in "Biedronce", "bilet" in "bilety").
      if (t.includes(` ${w} `) || (w.length >= 4 && t.includes(` ${w}`))) {
        if (!best || w.length > best.len) best = { key: c.key, len: w.length };
      }
    }
  }
  return best?.key ?? null;
}
