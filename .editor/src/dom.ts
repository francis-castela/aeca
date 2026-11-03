export function getElement<T extends HTMLElement>(
  selector: string,
  type: { new(...args: any[]): T }
): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) {
    throw new Error(`Elemento não encontrado ou inválido: ${selector}`);
  }
  return element;
}
