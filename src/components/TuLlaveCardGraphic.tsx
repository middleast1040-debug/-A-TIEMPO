import React from 'react';
import type { TuLlaveCard, TuLlaveTransaction } from '../types/tullave';
import { PhysicalTuLlaveCard } from './MiTarjetaSimple';

interface TuLlaveCardGraphicProps {
  card: TuLlaveCard;
  fare?: number;
  transactions?: TuLlaveTransaction[];
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export interface CardTypeDisplayInfo {
  label: string;
  desc: string;
  badgeClass?: string;
}

export function getCardTypeDisplay(card: TuLlaveCard, cityId?: string): CardTypeDisplayInfo {
  const city = cityId || card.cityId || 'bogota';

  // Medellín (Metro / Cívica)
  if (city === 'medellin') {
    switch (card.type) {
      case 'personalizada':
        return { label: 'Cívica Personalizada', desc: 'Integración Metro • Tarifa Cívica' };
      case 'basica':
        return { label: 'Cívica Al Portador', desc: 'Sin personalizar • Tarifa Plena' };
      case 'sisben':
        return { label: 'Cívica Tarifa Social', desc: 'Tarifa Social Metro Medellín' };
      case 'adulto_mayor':
        return { label: 'Cívica Adulto Mayor', desc: 'Beneficio Preferencial +62' };
      case 'estudiantil':
        return { label: 'Cívica Estudiantil', desc: 'Convenio Metro Estudiantil' };
      default:
        return { label: 'Cívica Metro', desc: 'Metro de Medellín • Metroplús' };
    }
  }

  // Cali (MÍO)
  if (city === 'cali') {
    switch (card.type) {
      case 'personalizada':
        return { label: 'MÍO Personalizada', desc: 'Integración MÍO • Viaje a Crédito' };
      case 'basica':
        return { label: 'MÍO Al Portador', desc: 'Al Portador • Tarifa Regular' };
      case 'sisben':
        return { label: 'MÍO Tarifa Social', desc: 'Tarifa Social Alcaldía de Cali' };
      case 'adulto_mayor':
        return { label: 'MÍO Adulto Mayor', desc: 'Tarifa Preferencial +62' };
      case 'estudiantil':
        return { label: 'MÍO Estudiantil', desc: 'Convenio Estudiantil MÍO' };
      default:
        return { label: 'Tarjeta MÍO', desc: 'Masivo Integrado de Occidente' };
    }
  }

  // Barranquilla (Transmetro)
  if (city === 'barranquilla') {
    switch (card.type) {
      case 'personalizada':
        return { label: 'Transmetro Personalizada', desc: 'Rutas Troncales & Alimentadoras' };
      case 'basica':
        return { label: 'Transmetro Al Portador', desc: 'Tarjeta Recargable Estándar' };
      case 'sisben':
        return { label: 'Transmetro Sisbén', desc: 'Tarifa Social Distrital' };
      case 'adulto_mayor':
        return { label: 'Transmetro Adulto Mayor', desc: 'Tarifa Preferencial' };
      default:
        return { label: 'Tarjeta Transmetro', desc: 'Sistema Masivo Barranquilla' };
    }
  }

  // Bogotá (TuLlave / SITP)
  if (card.transMiPassPlan?.isActive) {
    return { label: 'TransMiPass', desc: 'Abono 65 ingresos / 30 días' };
  }

  switch (card.type) {
    case 'personalizada':
      return { label: 'TuLlave Personalizada', desc: 'Transbordo $0 • 2 Viajes a Crédito' };
    case 'basica':
      return { label: 'TuLlave Básica', desc: 'Al Portador • Tarifa Estándar' };
    case 'sisben':
      return { label: 'TuLlave Sisbén', desc: 'Pasajes gratis mensuales según perfil' };
    case 'adulto_mayor':
      return { label: 'TuLlave Adulto Mayor', desc: 'Beneficio Preferencial +62' };
    case 'estudiantil':
      return { label: 'TuLlave personalizada · Estudiante', desc: 'Subsidio escolar sobre tarjeta personalizada' };
    case 'hibrida':
      return { label: 'Híbrida bancaria', desc: 'Plástico bancario aliado' };
    case 'discapacidad':
      return { label: 'TuLlave Discapacidad', desc: 'Pasajes gratis mensuales según perfil' };
    case 'transmipass':
      return { label: 'TransMiPass', desc: 'Abono 65 ingresos / 30 días' };
    case 'eventual':
      return { label: 'TuLlave Univiaje', desc: 'Viaje Único / Turista' };
    default:
      return { label: 'Tarjeta TuLlave', desc: 'SITP • TransMilenio' };
  }
}

export const TuLlaveCardGraphic: React.FC<TuLlaveCardGraphicProps> = ({ card, fare, transactions }) => (
  <PhysicalTuLlaveCard
    card={card}
    fare={fare}
    citySystemName={card.systemBrand || 'TuLlave'}
    transactions={transactions}
  />
);
