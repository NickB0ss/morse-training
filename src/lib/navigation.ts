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
	{ href: '/', label: 'Início', summary: 'Progresso, streak e o próximo passo recomendado.' },
	{ href: '/learn', label: 'Aprender', summary: 'Método Koch: um caractere novo por vez, só pelo som.' },
	{ href: '/copy', label: 'Receber', summary: 'Ouvir e escrever, com correção alinhada caractere a caractere.' },
	{ href: '/send', label: 'Transmitir', summary: 'Chavear com straight key ou paddle iâmbico, com sidetone.' },
	{ href: '/timing', label: 'Timing', summary: 'Análise do punho: dit, dah, gaps e score de consistência.' },
	{ href: '/reference', label: 'Referência', summary: 'A tabela completa, para consulta — não para treino.' },
	{ href: '/stats', label: 'Estatísticas', summary: 'Evolução, precisão por caractere e matriz de confusão.' },
	{ href: '/settings', label: 'Configurações', summary: 'Velocidade e som do treino.' }
];
