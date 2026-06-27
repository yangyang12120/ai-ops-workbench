# 成交计划表与规则沉淀表模板

## 成交计划表

对应文件：`data/trade-plans.csv`

每一笔计划或复盘补录至少填写：

```text
plan_id：
date：
contract：
direction：
planned_level：
setup_type：
direction_cycle：
structure_cycle：
entry_cycle：
entry_trigger：
entry_zone：
invalid_condition：
initial_stop：
first_target：
protect_rule：
pause_rule：
position_plan：
```

复盘后补充：

```text
actual_entry：
actual_exit：
realized_pnl：
plan_clarity_score：
entry_quality_score：
risk_control_score：
execution_discipline_score：
overall_score：
score_note：
execution_status：
review_result：
issue_tags：
review_file：
```

评分标准固定为：

| 评分项 | 含义 |
|---|---|
| plan_clarity_score | 计划清晰度：入场、失效、目标、周期是否明确 |
| entry_quality_score | 入场质量：位置、确认、盈亏比是否合理 |
| risk_control_score | 风控质量：止损、仓位、保护规则是否明确并执行 |
| execution_discipline_score | 执行纪律：是否按计划、是否暂停、是否计划外反手 |
| overall_score | 综合评分，默认四项平均；纯平仓管理单可排除入场质量 |
| score_note | 简短说明为什么这样打分 |

如果某笔是纯平仓管理，不评价入场，`entry_quality_score` 可填 `0`，综合分按其余三项计算。

## 规则沉淀表

对应文件：`data/rule-log.csv`

每条规则至少包含：

```text
rule_id：
rule_name：
category：
source_date：
source_case：
trigger_condition：
required_action：
status：
violation_examples：
success_examples：
next_check：
```

## 使用原则

1. 成交计划表记录“这笔单本来应该怎么做”和“最后实际怎么做”。
2. 规则沉淀表记录“这条规则从哪次错误/成功里来”和“以后怎么检查”。
3. 如果一笔交易没有独立计划，也要记录，`planned_level` 标为 `计划外`，这样后续才能统计。
