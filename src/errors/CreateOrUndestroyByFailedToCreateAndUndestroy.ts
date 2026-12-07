import Dream from '../Dream.js'
import {
  CreateOrFindFailureCause,
  describeAttributes,
  describeDefaultScopes,
  describePossibleCauses,
  UNDETERMINED_CREATE_OR_FIND_FAILURE,
} from './CreateOrFindByFailedToCreateAndFind.js'

export default class CreateOrUndestroyByFailedToCreateAndUndestroy extends Error {
  private dreamClass: typeof Dream
  private failureCause: CreateOrFindFailureCause

  /**
   * @param dreamClass - the model `createOrUndestroyBy` was called on
   * @param failureCause - what could be told about why the record that
   * blocked the insert was not found. The SoftDelete scope is never among its
   * default scopes, since the lookup already removed it.
   */
  constructor(
    dreamClass: typeof Dream,
    failureCause: CreateOrFindFailureCause = UNDETERMINED_CREATE_OR_FIND_FAILURE
  ) {
    super()
    this.dreamClass = dreamClass
    this.failureCause = failureCause
  }

  public override get message() {
    const name = this.dreamClass.sanitizedName
    const failureCause = this.failureCause

    switch (failureCause.kind) {
      case 'conflictingAttributes':
        return `
Failed to create instance of ${name}: the insert violated a uniqueness constraint,
and no ${name} matching the find attributes, live or soft-deleted, was found.

The violated unique index covers the \`with\`/\`createWith\` ${describeAttributes(failureCause.attributes)},
so one of those values likely conflicts with a different record. createOrUndestroyBy
looks the existing record up by the find attributes only; to find a record by
${failureCause.attributes.join(', ')}, pass it as a find attribute instead.
        `

      case 'hiddenByDefaultScope':
        return `
Failed to create instance of ${name}: the insert violated a uniqueness constraint,
and the ${name} matching the find attributes was not found because it is
likely hidden by ${describeDefaultScopes(failureCause.defaultScopes)}.

createOrUndestroyBy removes only the SoftDelete default scope when it looks the
record up, so it cannot restore or update a record another default scope hides.
Narrow the unique index so that it covers only the records those default scopes
return (for example, a partial unique index).
        `

      case 'undetermined':
        return `
Failed to create instance of ${name}: the insert violated a uniqueness constraint,
and no ${name} matching the find attributes, live or soft-deleted, was found.

Possible causes:
${describePossibleCauses(failureCause, '`with`/`createWith`')}
        `
    }
  }
}
