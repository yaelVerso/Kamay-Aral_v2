'use client'

import { useState } from 'react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'

interface ReorderableListProps<T extends { id: string }> {
  items: T[]
  onReorder: (orderedItems: T[]) => void | Promise<void>
  renderItem: (item: T, dragHandle: React.ReactNode) => React.ReactNode
  disabled?: boolean
}

function SortableRow<T extends { id: string }>({
  item,
  renderItem,
  disabled,
}: {
  item: T
  renderItem: ReorderableListProps<T>['renderItem']
  disabled?: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }
  const dragHandle = disabled ? null : (
    <button
      type="button"
      {...attributes}
      {...listeners}
      className="shrink-0 cursor-grab touch-none p-1 text-muted-foreground hover:text-foreground active:cursor-grabbing"
      aria-label="Drag to reorder"
    >
      <GripVertical className="h-4 w-4" />
    </button>
  )
  return (
    <div ref={setNodeRef} style={style}>
      {renderItem(item, dragHandle)}
    </div>
  )
}

/** Drag-to-reorder wrapper. Persists the new order via `onReorder`, keyed by item.id. */
export default function ReorderableList<T extends { id: string }>({
  items,
  onReorder,
  renderItem,
  disabled,
}: ReorderableListProps<T>) {
  const [localItems, setLocalItems] = useState(items)
  const [knownIds, setKnownIds] = useState(() => items.map((i) => i.id).join(','))
  const currentIds = items.map((i) => i.id).join(',')
  if (currentIds !== knownIds) {
    setKnownIds(currentIds)
    setLocalItems(items)
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = localItems.findIndex((i) => i.id === active.id)
    const newIndex = localItems.findIndex((i) => i.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    const reordered = arrayMove(localItems, oldIndex, newIndex)
    setLocalItems(reordered)
    void onReorder(reordered)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={localItems.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">
          {localItems.map((item) => (
            <SortableRow key={item.id} item={item} renderItem={renderItem} disabled={disabled} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
