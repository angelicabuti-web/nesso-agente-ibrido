export const ticketTool = {
  name: 'analyze_tickets',
  description: 'Analizza con Python e pandas i ticket sintetici del CSV e produce un grafico. Usa per conteggi, tempi medi, soddisfazione e qualità dei dati.',
  parameters: {
    type: 'OBJECT',
    properties: {
      metric: { type: 'STRING', enum: ['count', 'mean_first_response', 'mean_resolution', 'mean_satisfaction'], description: 'count per numero ticket; le altre sono medie dei rispettivi campi.' },
      dimension: { type: 'STRING', enum: ['month', 'area', 'campus', 'channel', 'status', 'category'], description: 'Raggruppamento desiderato per il grafico.' },
    },
    required: ['metric', 'dimension'],
  },
};

export function presentTicketAnalysis(analysis) {
  const { chart, ...facts } = analysis;
  const values = facts.points.map((point) => point.value);
  return {
    graph: { image: chart, title: `${facts.metric_label} per ${facts.dimension_label.toLowerCase()}`, summary: facts },
    response: { ...facts, range: { minimum: Math.min(...values), maximum: Math.max(...values) } },
  };
}
