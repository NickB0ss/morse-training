/**
 * Q codes and common radio abbreviations (RF-6.3). Reference-only content,
 * deliberately separate from `alphabet.ts`'s `CHARACTERS` table: each entry
 * here is a whole word (`QTH`, `73`), not a single Morse character, so it
 * has no `pattern`/`kind` of its own — `/reference` derives a display
 * pattern with `encode.textToPattern` instead.
 */

export interface QCode {
	code: string;
	meaning: string;
}

export const Q_CODES: readonly QCode[] = [
	{ code: 'QRM', meaning: 'Interferência de outras estações' },
	{ code: 'QRN', meaning: 'Interferência atmosférica (estática)' },
	{ code: 'QRO', meaning: 'Aumente a potência' },
	{ code: 'QRP', meaning: 'Diminua a potência / opero com baixa potência' },
	{ code: 'QRQ', meaning: 'Envie mais rápido' },
	{ code: 'QRS', meaning: 'Envie mais devagar' },
	{ code: 'QRT', meaning: 'Pare de transmitir' },
	{ code: 'QRU', meaning: 'Não tenho nada para você' },
	{ code: 'QRV', meaning: 'Estou pronto' },
	{ code: 'QRX', meaning: 'Aguarde, vou chamar de novo' },
	{ code: 'QRZ', meaning: 'Quem está me chamando?' },
	{ code: 'QSB', meaning: 'Seu sinal está desvanecendo' },
	{ code: 'QSL', meaning: 'Confirmo o recebimento' },
	{ code: 'QSO', meaning: 'Um contato/conversa por rádio' },
	{ code: 'QSY', meaning: 'Mude de frequência' },
	{ code: 'QTC', meaning: 'Tenho uma mensagem para você' },
	{ code: 'QTH', meaning: 'Minha localização é...' }
];

export const ABBREVIATIONS: readonly QCode[] = [
	{ code: 'CQ', meaning: 'Chamada geral, para qualquer estação' },
	{ code: 'DE', meaning: '"De" — precede o indicativo de quem está chamando' },
	{ code: 'K', meaning: 'Convite para transmitir: vai em frente' },
	{ code: 'AR', meaning: 'Fim de mensagem (prosign, também "+")' },
	{ code: 'SK', meaning: 'Fim de contato (prosign)' },
	{ code: 'BK', meaning: 'Interrupção — de volta a você' },
	{ code: 'HW', meaning: 'Como você me recebe?' },
	{ code: 'RST', meaning: 'Relatório de sinal: legibilidade, força, tom' },
	{ code: 'TNX', meaning: 'Obrigado (thanks)' },
	{ code: 'FER', meaning: 'Por (for)' },
	{ code: 'UR', meaning: 'Seu/sua (your)' },
	{ code: 'HR', meaning: 'Aqui (here)' },
	{ code: 'ES', meaning: 'E (and)' },
	{ code: 'OM', meaning: 'Meu caro (old man) — forma de tratamento entre operadores' },
	{ code: 'FB', meaning: 'Muito bom (fine business)' },
	{ code: 'GL', meaning: 'Boa sorte (good luck)' },
	{ code: 'GM', meaning: 'Bom dia (good morning)' },
	{ code: 'RPRT', meaning: 'Relatório (report)' },
	{ code: '73', meaning: 'Cumprimentos, até logo' }
];
