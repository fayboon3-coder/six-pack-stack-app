import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
vi.mock('../src/lib/supabase', () => ({ supabase: {}, SUPABASE_URL: '', SUPABASE_KEY: '' }));
vi.mock('../src/lib/images', () => ({ IMG: {} }));
import { supplementMatch } from '../src/lib/scan';

describe('supplement match', () => {
  it('uses the product, not the brand', () => {
    expect(supplementMatch(null, 'Micronized Creatine Powder', 'Micronized Creatine Powder Optimum Nutrition')?.name).toBe('Creatine');
  });
  it('finds common products', () => {
    expect(supplementMatch('Gold Standard 100% Whey')?.name).toBe('Whey Protein');
    expect(supplementMatch('AG1 Athletic Greens')?.name).toBe('Greens Powders');
    expect(supplementMatch('Hydroxycut Hardcore Elite')?.name).toBe('Fat Burners');
    expect(supplementMatch('Plain rice cakes')).toBeNull();
  });
});

import { barcodeVariants, readProduct } from '../src/lib/scan';

describe('barcode products', () => {
  it('tries UPC and EAN forms', () => {
    expect(barcodeVariants('012345678905')).toEqual(['012345678905', '0012345678905']);
    expect(barcodeVariants('0012345678905')).toEqual(['0012345678905', '012345678905']);
  });
  it('uses per-serving numbers when the label has them', () => {
    const r = readProduct({ product_name: 'Greek Yogurt', brands: 'Fage, Total', serving_size: '170 g', nutriments: { 'energy-kcal_serving': 90, proteins_serving: 18, carbohydrates_serving: 5, fat_serving: 0, sodium_serving: 0.065, 'energy-kcal_100g': 53, proteins_100g: 10.6 } })!;
    expect(r).toMatchObject({ name: 'Greek Yogurt', brand: 'Fage', serving: '170 g', per: 'serving', kcal: 90, protein: 18, sodium: 65 });
  });
  it('works out a serving from per 100 g and the serving weight', () => {
    const r = readProduct({ product_name: 'Chips', serving_size: '28 g', serving_quantity: 28, nutriments: { 'energy-kcal_100g': 536, proteins_100g: 7, fat_100g: 35, salt_100g: 1.25 } })!;
    expect(r).toMatchObject({ per: 'serving', serving: '28 g', kcal: 150, protein: 2, fat: 10, sodium: 140 });
  });
  it('converts kJ and falls back to per 100 g', () => {
    const r = readProduct({ product_name: 'Oats', nutriments: { 'energy-kj_100g': 1550, proteins_100g: 13 } })!;
    expect(r).toMatchObject({ per: '100g', serving: '100 g', kcal: 370, protein: 13 });
  });
  it('skips products with no numbers', () => {
    expect(readProduct({ product_name: 'Mystery', nutriments: {} })).toBeNull();
  });
});
