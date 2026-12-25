import { useState } from 'react';
import { IconButton, Title, Present } from '../ui';
import { ExerciseDetail } from './ExerciseDetail';
import { ExerciseList, NewExercise } from './ExerciseList';

export function ExercisesScreen() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string>();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <ExerciseList query={query} setQuery={setQuery} onPress={setOpen} header={
        <Title text="Exercises" right={<IconButton name="add" label="New exercise" glass onPress={() => setCreating(true)} />} />
      } />
      <Present>{open && <ExerciseDetail id={open} close={() => setOpen(undefined)} />}</Present>
      <Present>{creating && <NewExercise name={query} close={() => setCreating(false)} />}</Present>
    </>
  );
}
