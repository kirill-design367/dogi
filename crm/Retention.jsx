import React from "react";
import { num, sources } from "./common";
import { inGroup, retention, retentionBySource } from "./customers";

export function CustomerGroups({ clients, filter, onSelect }) {
  const stats = retention(clients);
  const tiles = [
    ["prospect", "Без покупок", "Уточнить интерес"],
    ["secondDue", "За вторым боксом", "Срок контакта наступил"],
    ["regular", "Постоянные", "Три покупки и больше"],
    ["dormant", "Давно не покупали", "Перерыв от 90 дней"],
  ];
  return (
    <section className="retention panel">
      <div className="bar wrap">
        <h2>Повторные продажи</h2>
        <button className="link" onClick={() => onSelect("")}>
          Вся база · {num(clients.length)}
        </button>
      </div>
      <div className="groupTiles">
        {tiles.map(([key, title, note]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => onSelect(filter === key ? "" : key)}
          >
            <span>{title}</span>
            <strong>
              {num(clients.filter((c) => inGroup(c, key)).length)}
            </strong>
            <small>{note}</small>
          </button>
        ))}
      </div>
      <div className="bar wrap">
        <div>
          <strong>
            Первая → вторая покупка за 60 дней ·{" "}
            {stats.rate == null ? "—" : num(stats.rate) + "%"}
          </strong>
          <small>
            {stats.total
              ? "Вернулись " +
                stats.returned +
                " из " +
                stats.total +
                ". Первая покупка была минимум 60 дней назад."
              : "Показатель появится через 60 дней после первой реальной покупки."}
          </small>
        </div>
        {stats.total > stats.returned && (
          <button className="outline" onClick={() => onSelect("missed")}>
            Кто не вернулся за 60 дней
          </button>
        )}
      </div>
      {stats.total > 0 && (
        <details>
          <summary>Возврат за 60 дней по источнику первой покупки</summary>
          {retentionBySource(clients).map(
            ({ source, rate, returned, total }) => (
              <div key={source} className="bar wrap">
                <span>{sources[source] || sources.unknown}</span>
                <strong>
                  {num(rate)}% · {returned} из {total}
                </strong>
              </div>
            ),
          )}
        </details>
      )}
    </section>
  );
}
