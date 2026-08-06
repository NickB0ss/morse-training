/** The eight screens of the product, in the order they appear in the header. */
export interface NavItem {
	readonly href: string;
	readonly label: string;
	/** One line describing what the screen is for. */
	readonly summary: string;
	/** Roadmap phase that makes the screen real. `undefined` = already usable. */
	readonly phase?: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
	{ href: '/', label: 'Início', summary: 'Progresso, streak e o próximo passo recomendado.', phase: 'Fase 4' },
	{ href: '/learn', label: 'Aprender', summary: 'Método Koch: um caractere novo por vez, só pelo som.', phase: 'Fase 4' },
	{ href: '/copy', label: 'Receber', summary: 'Ouvir e escrever, com correção alinhada caractere a caractere.', phase: 'Fase 1' },
	{ href: '/send', label: 'Transmitir', summary: 'Chavear com straight key ou paddle iâmbico, com sidetone.', phase: 'Fase 2' },
	{ href: '/timing', label: 'Timing', summary: 'Análise do punho: dit, dah, gaps e score de consistência.', phase: 'Fase 3' },
	{ href: '/reference', label: 'Referência', summary: 'A tabela completa, para consulta — não para treino.' },
	{ href: '/stats', label: 'Estatísticas', summary: 'Evolução, precisão por caractere e matriz de confusão.', phase: 'Fase 4' },
	{ href: '/settings', label: 'Configurações', summary: 'Velocidade, tom, teclas e seus dados.', phase: 'Fase 1' }
];
