import { Network, Database, Lock, Activity } from 'lucide-react';

interface EmptyStateProps {
  onSuggestionClick: (text: string) => void;
}

export function EmptyState({ onSuggestionClick }: EmptyStateProps) {
  const suggestions = [
    {
      icon: Network,
      title: "Architecture SCADA",
      text: "Concevoir une architecture réseau redondante pour un système SCADA avec ségrégation IT/OT."
    },
    {
      icon: Database,
      title: "Historisation de données",
      text: "Meilleures pratiques pour structurer une base de données de séries temporelles industrielles ?"
    },
    {
      icon: Lock,
      title: "Sécurité Industrielle",
      text: "Évaluer les risques de sécurité sur un protocole Modbus TCP non chiffré et proposer des mitigations."
    },
    {
      icon: Activity,
      title: "Optimisation de flux",
      text: "Proposer un modèle de données MES pour le suivi du Taux de Rendement Synthétique (TRS)."
    }
  ];

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 md:p-8 animate-in fade-in duration-700">
      <div className="max-w-2xl w-full space-y-10">
        
        {/* Hero Section */}
        <div className="flex flex-col items-center text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/10 shadow-sm">
            <Network className="w-8 h-8 text-primary" />
          </div>
          
          <div className="space-y-3">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
              Comment puis-je vous aider ?
            </h1>
            <p className="text-muted-foreground text-sm md:text-base max-w-lg mx-auto">
              ArchiTech est votre assistant expert en architecture logicielle et supervision industrielle.
            </p>
          </div>
        </div>

        {/* Suggestions Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {suggestions.map((item, idx) => (
            <button
              key={idx}
              onClick={() => onSuggestionClick(item.text)}
              className="flex flex-col items-start p-4 bg-card border border-border hover:border-primary/30 hover:shadow-[0_2px_10px_-3px_rgba(0,0,0,0.05)] transition-all duration-200 group text-left rounded-xl"
            >
              <div className="flex items-center gap-3 mb-2.5">
                <div className="p-1.5 bg-primary/10 rounded-lg text-primary group-hover:scale-105 transition-transform">
                  <item.icon className="w-4 h-4" />
                </div>
                <h3 className="font-medium text-foreground text-sm">
                  {item.title}
                </h3>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {item.text}
              </p>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
