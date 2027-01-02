import { AssistantButton } from '../assistant/global-assistant';
import { AnalysisDialog } from '../analysis/analysis-dialog';
import Link from 'next/link';
import { RowActions } from '../../components/row-actions';
import { Card, Badge } from '../../components/ui';
import {
  type Activity,
  sports,
  sources,
  formatNumber,
  duration,
  formatPace,
} from './types';

const date = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});
const time = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

export function ActivityTable({
  items,
  filtered,
  assistant,
}: {
  items: Activity[];
  filtered: boolean;
  assistant?: boolean;
}) {
  return (
    <Card title="Histórico de atividades">
      {!items.length ? (
        <div className="empty-state">
          <p>
            {filtered
              ? 'Nenhuma atividade corresponde aos filtros.'
              : 'O histórico começa com a primeira atividade recebida de um aluno.'}
          </p>
        </div>
      ) : (
        <table
          className="training-history"
          aria-label="Histórico de atividades"
        >
          <thead>
            <tr>
              {[
                'Treino',
                'Data',
                'Distância',
                'Duração',
                'Ritmo',
                'Origem',
                'Ações',
              ].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const sport = sports[item.sport] ?? item.sport;
              const title = item.name?.trim() || sport;
              const started = new Date(item.startedAt);
              return (
                <tr key={item.id}>
                  <td>
                    <Link
                      className="history-title"
                      href={`/atividades/${item.id}`}
                    >
                      {title}
                    </Link>
                    <small>
                      {item.athleteName}
                      {title !== sport && ' · ' + sport}
                    </small>
                  </td>
                  <td>
                    <time dateTime={item.startedAt}>
                      {date.format(started)}
                      <small>{time.format(started)}</small>
                    </time>
                  </td>
                  <td data-label="Distância">
                    {formatNumber(item.distanceMeters, ' km', 1000)}
                  </td>
                  <td data-label="Duração">{duration(item.durationSeconds)}</td>
                  <td data-label="Ritmo">
                    {formatPace(item.paceSecondsPerKm)}
                  </td>
                  <td>
                    {sources[item.source] ?? item.source}
                    <small>
                      {item.sampleCount
                        ? 'Com amostras'
                        : item.splitCount
                          ? 'Com voltas'
                          : 'Somente resumo'}
                    </small>
                    {item.isSynthetic && (
                      <Badge tone="warning">Dados sintéticos</Badge>
                    )}
                  </td>
                  <td>
                    <div className="training-actions">
                      {assistant && (
                        <>
                          <AssistantButton
                            athleteId={item.athleteId}
                            activityId={item.id}
                          >
                            Perguntar
                          </AssistantButton>
                          <AnalysisDialog
                            athleteId={item.athleteId}
                            activityId={item.id}
                            subtitle={[
                              item.athleteName,
                              title,
                              date.format(started),
                              time.format(started),
                            ].join(' · ')}
                            trigger="Gráficos"
                          />
                        </>
                      )}
                      <RowActions label={title + ' · ' + item.athleteName}>
                        <Link href={`/analise-esportiva/${item.id}`}>
                          Analisar atividade
                        </Link>
                        <Link href={`/atividades/${item.id}`}>
                          Explorar dados
                        </Link>
                        <Link href={`/alunos/${item.athleteId}`}>
                          Perfil do aluno
                        </Link>
                      </RowActions>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
