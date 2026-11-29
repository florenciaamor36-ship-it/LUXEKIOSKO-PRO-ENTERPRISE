import { Product, Sale } from '../types';

/**
 * The original implementation called Gemini directly from the browser.
 * That would expose any API key in a public client bundle. Keep the feature
 * visibly unavailable until requests can be routed through a secured backend.
 */
export async function getKioskInsights(_products: Product[], _sales: Sale[]) {
  return 'El consultor IA está pausado en esta copia: su versión original llamaba a Gemini desde el navegador. Se reactivará cuando exista un backend seguro que proteja la clave y los datos del negocio.';
}
