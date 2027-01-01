import { Distribution } from '../../../design-system/distribution';
import { ControlExamples } from '../../../design-system/control-examples';
import { Card, MetricCard, Badge } from '../../../components/ui';
import { Select } from '../../../components/select';
import { DateInput } from '../../../components/date-input';
import { ThemeToggle } from '../../../components/theme-toggle';
export default function Materials() {
  return (
    <main className="main-content glass-workspace" id="dashboard">
      <header className="page-header">
        <h1>Materiais e componentes</h1>
        <ThemeToggle />
      </header>
      <Card title="Profundidade">
        <div className="material-gallery">
          {['clear', 'thin', 'regular', 'thick', 'solid'].map((m) => (
            <span key={m} className={'glass-' + m} data-glass>
              {m}
            </span>
          ))}
        </div>
      </Card>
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
      <Card title="Revisão de exemplo">
        <ControlExamples />
      </Card>
      <Card title="Atividades de exemplo">
        <div className="chart-examples">
          {(['bars', 'donut'] as const).map((variant) => (
            <Distribution
              key={variant}
              variant={variant}
              label={
                variant === 'bars'
                  ? 'Sessões por modalidade'
                  : 'Distribuição das sessões'
              }
              items={[
                { label: 'Corrida', value: 5 },
                { label: 'Natação', value: 2 },
                { label: 'Ciclismo', value: 3 },
              ]}
            />
          ))}
        </div>
      </Card>
      <MetricCard label="Distância de exemplo">5 km</MetricCard>
      <Card title="Estados">
        <Badge tone="success">Concluído</Badge>
      </Card>
    </main>
  );
}
