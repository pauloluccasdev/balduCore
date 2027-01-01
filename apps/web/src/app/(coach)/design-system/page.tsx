import { Card, MetricCard, Badge } from '../../../components/ui';
import { Select } from '../../../components/select';
import { DateInput } from '../../../components/date-input';
import { ThemeToggle } from '../../../components/theme-toggle';
export default function Materials() {
  return (
    <main className="main-content profile-stack" id="dashboard">
      <header className="page-header">
        <h1>Componentes da plataforma</h1>
        <ThemeToggle />
      </header>
      <Card title="Controles">
        <div className="athlete-filters">
          <label>
            Modalidade
            <Select>
              <option>Corrida</option>
              <option>Ciclismo</option>
            </Select>
          </label>
          <label>
            Dia
            <DateInput name="dia" aria-label="Dia" />
          </label>
          <button className="button" disabled>
            Indisponível
          </button>
        </div>
      </Card>
      <MetricCard label="Distância de exemplo">5 km</MetricCard>
      <Card title="Estados">
        <Badge tone="success">Concluído</Badge>
      </Card>
    </main>
  );
}
