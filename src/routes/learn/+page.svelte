<script lang="ts">
	import UnderConstruction from '$lib/components/UnderConstruction.svelte';
</script>

<svelte:head><title>Aprender · Morse Training</title></svelte:head>

<UnderConstruction
	title="Aprender"
	summary="Método Koch: começa com K e M a 20 WPM, e um caractere novo só entra quando a precisão passa de 90%."
	phase="Chega na fase 4"
	planned={[
		'Toca um caractere do conjunto ativo, com viés para o novo e para os que você mais erra',
		'Você responde pela tecla — sem campo de texto, sem tabela na tela',
		'Erro mostra qual era, retoca o som e reenfileira o caractere',
		'Oferece desbloquear o próximo da ordem Koch a ≥ 90% em 50 respostas',
		'Sessão de 5 minutos por padrão, gravada ao final'
	]}
/>
