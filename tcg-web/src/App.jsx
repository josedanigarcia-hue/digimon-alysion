import { useState, useEffect } from 'react';

function App() {
  const [cards, setCards] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Se ejecuta una vez al cargar la página para pedir las cartas a Spring Boot
  useEffect(() => {
    fetch('http://localhost:8080/api/cards')
      .then((res) => res.json())
      .then((data) => {
        setCards(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error conectando con la API:', err);
        setLoading(false);
      });
  }, []);

  // Filtro en tiempo real por nombre o número de carta
  const filteredCards = cards.filter(
    (card) =>
      card.name.toLowerCase().includes(search.toLowerCase()) ||
      card.cardNumber.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <header className="max-w-7xl mx-auto mb-8 flex flex-col sm:flex-row justify-between items-center gap-4">
        <h1 className="text-3xl font-bold text-blue-400">
          Digimon Alysion DB
        </h1>

        <input
          type="text"
          placeholder="Buscar por nombre o código (ej. Agumon, BT1-010)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-96 px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 focus:outline-none focus:border-blue-500"
        />
      </header>

      <main className="max-w-7xl mx-auto">
        {loading ? (
          <p className="text-center text-slate-400 mt-10">Cargando cartas desde MySQL...</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {filteredCards.map((card) => (
              <div
                key={card.id}
                className="bg-slate-800 rounded-lg overflow-hidden shadow-md hover:scale-105 transition-transform duration-200 cursor-pointer"
              >
                <img
                  src={card.imageUrl}
                  alt={card.name}
                  loading="lazy"
                  className="w-full h-auto"
                />
                <div className="p-2 text-center">
                  <p className="text-sm font-semibold truncate">{card.name}</p>
                  <p className="text-xs text-slate-400">
                    {card.cardNumber} · {card.color}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;