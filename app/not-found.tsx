import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="painel">
      <h1>Página não encontrada</h1>
      <Link className="botao" href="/">Voltar para a galeria</Link>
    </div>
  );
}
